/* Isolated Ren'Py exact-core graph adapter for narrative/RPG/interaction and typed data.
   The existing source Ren'Py adapter remains independent; no audiovisual translation here. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot);if(typeof module==='object')module.exports=api;else root.UGERenpyGraph=api;})(globalThis,function(C,G){
'use strict';
const FORMAT='uge-renpy-graph',VERSION=1,MAX_GRAPH_BYTES=G.MAX_GRAPH_BYTES,MAX_HISTORY=G.MAX_HISTORY;
function preflight(p){
 const errors=[],warnings=[];
 try{const v=C.validate(p);errors.push(...v.errors);warnings.push(...v.warnings);}catch{errors.push('Ren’Py Graph 專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 if(p.assets.length||p.scenes.some(s=>s.pages.some(pg=>pg.cues.length||pg.direction!==undefined)))errors.push('Ren’Py Graph 目前不支援影音素材、cue 或演出時長；請使用適用的獨立演出轉接器。');
 if(errors.length)return {errors,warnings};
 const base=G.preflight(p);errors.push(...base.errors.map(x=>x.replaceAll('Godot','Ren’Py Graph')));for(const w of base.warnings)if(!warnings.includes(w))warnings.push(w);
 warnings.push('此 Ren’Py Graph 是資料驅動的獨立故事工作台；RPG／調查互動僅執行已作者定義的事件及合法選項，不提供自由戰鬥或任意規則腳本。');
 return {errors,warnings};
}
function buildGraph(p){
 const v=preflight(p);if(v.errors.length)throw Error(v.errors.join('\n'));
 let base;try{base=G.buildGraph(p);}catch(e){throw Error(String(e.message||e).replaceAll('Godot','Ren’Py Graph'));}
 const graph={...base,schema:VERSION,format:FORMAT,revision:'renpy-graph1-'+base.revision};
 if(new TextEncoder().encode(JSON.stringify(graph)).length>MAX_GRAPH_BYTES)throw Error('Ren’Py Graph 狀態圖超過 24 MiB，拒絕不完整匯出');
 return graph;
}
const RUNTIME=`# Adapter-owned fixed data runtime. No authored Python expressions.
init python:
    import json as uge_json
    import copy as uge_copy
    import builtins as uge_builtins

    UGE_GRAPH_MAX_BYTES = ${MAX_GRAPH_BYTES}
    UGE_GRAPH_MAX_HISTORY = ${MAX_HISTORY}
    UGE_GRAPH_MAX_SAVE_BYTES = 1048576
    UGE_GRAPH_PANEL_CHARS = 2500

    with renpy.open_file("uge_graph.json") as uge_graph_handle:
        uge_graph_bytes = uge_graph_handle.read(UGE_GRAPH_MAX_BYTES + 1)
    if len(uge_graph_bytes) > UGE_GRAPH_MAX_BYTES:
        raise ValueError("UGE graph is too large")
    def uge_graph_unique_pairs(pairs):
        out = {}
        for key, value in pairs:
            if key in out:
                raise ValueError("Duplicate UGE JSON field")
            out[key] = value
        return out

    uge_graph = uge_json.loads(uge_graph_bytes.decode("utf-8"), object_pairs_hook=uge_graph_unique_pairs)
    del uge_graph_bytes
    del uge_graph_handle
    if not isinstance(uge_graph, uge_builtins.dict) or uge_graph.get("format") != "uge-renpy-graph" or uge_graph.get("schema") != 1:
        raise ValueError("Invalid UGE graph format")

    def uge_graph_current(route):
        if not route or route[-1] not in uge_graph["nodes"]:
            raise ValueError("Unknown UGE story position")
        return uge_copy.deepcopy(uge_graph["nodes"][route[-1]])

    def uge_graph_validate_route(route):
        if not isinstance(route, uge_builtins.list) or not route or len(route) > UGE_GRAPH_MAX_HISTORY or route[0] != uge_graph["entry"]:
            raise ValueError("Invalid UGE route entry/length")
        previous = None
        for node_id in route:
            if not isinstance(node_id, str) or node_id not in uge_graph["nodes"]:
                raise ValueError("Unknown UGE route node")
            if previous is not None and not any(edge["target"] == node_id for edge in uge_graph["nodes"][previous]["edges"]):
                raise ValueError("Invalid UGE route adjacency")
            previous = node_id
        return True

    def uge_graph_advance(route, action):
        uge_graph_validate_route(route)
        if len(route) >= UGE_GRAPH_MAX_HISTORY:
            raise ValueError("UGE route history limit reached")
        if not isinstance(action, str):
            raise ValueError("Invalid UGE action")
        for edge in uge_graph["nodes"][route[-1]]["edges"]:
            if edge["action"] == action:
                return list(route) + [edge["target"]]
        raise ValueError("UGE action unavailable")

    def uge_graph_back(route):
        uge_graph_validate_route(route)
        return list(route[:-1]) if len(route) > 1 else list(route)

    def uge_graph_command(route, command):
        if not isinstance(command, (tuple, uge_builtins.list)) or len(command) != 2:
            raise ValueError("Invalid UGE screen command")
        if command[0] == "edge":
            return uge_graph_advance(route, command[1])
        if command == ("back", None) or command == ["back", None]:
            return uge_graph_back(route)
        if command == ("restart", None) or command == ["restart", None]:
            return [uge_graph["entry"]]
        raise ValueError("Invalid UGE screen command")

    def uge_graph_save_text(route):
        uge_graph_validate_route(route)
        raw = uge_json.dumps({"format": "uge-renpy-route", "schema": 1, "projectId": uge_graph["projectId"], "revision": uge_graph["revision"], "route": list(route)}, ensure_ascii=False, separators=(",", ":"))
        if len(raw.encode("utf-8")) > UGE_GRAPH_MAX_SAVE_BYTES:
            raise ValueError("UGE route save too large")
        return raw

    def uge_graph_restore_text(raw):
        if not isinstance(raw, str) or len(raw.encode("utf-8")) > UGE_GRAPH_MAX_SAVE_BYTES:
            raise ValueError("Invalid UGE route save")
        data = uge_json.loads(raw, object_pairs_hook=uge_graph_unique_pairs)
        if not isinstance(data, uge_builtins.dict) or set(data) != {"format", "schema", "projectId", "revision", "route"}:
            raise ValueError("Invalid UGE route save fields")
        if data["format"] != "uge-renpy-route" or type(data["schema"]) is not uge_builtins.int or data["schema"] != 1 or data["projectId"] != uge_graph["projectId"] or data["revision"] != uge_graph["revision"]:
            raise ValueError("Incompatible UGE route save")
        uge_graph_validate_route(data["route"])
        return list(data["route"])

    def uge_graph_reader_view(route):
        node = uge_graph["nodes"][route[-1]]
        # Never give screen scope the raw interaction snapshot or the entire graph.
        return {"display": uge_copy.deepcopy(node["display"]), "edges": uge_copy.deepcopy(node["edges"]), "hasInteraction": "interactionView" in node}

    def uge_graph_public_state(route):
        pos = uge_graph["nodes"][route[-1]]["position"]
        out = {"variables": pos["state"], "firedEvents": pos["firedEvents"]}
        if "rpg" in pos:
            out["rpg"] = pos["rpg"]
        return uge_copy.deepcopy(out)

    def uge_graph_interaction_view(route):
        return uge_copy.deepcopy(uge_graph["nodes"][route[-1]].get("interactionView"))

    def uge_graph_tables():
        return [{"id": t["id"], "name": t["name"], "rows": len(t["rows"])} for t in uge_graph.get("tables", [])]

    def uge_graph_table(table_id):
        for t in uge_graph.get("tables", []):
            if t["id"] == table_id:
                return uge_copy.deepcopy(t)
        return None

    def uge_graph_row(table_id, row_id):
        # Exact authored JSON int/bool/string/null types, no lossy float conversion.
        for t in uge_graph.get("tables", []):
            if t["id"] == table_id:
                for row in t["rows"]:
                    if row["id"] == row_id:
                        return uge_copy.deepcopy(row)
        return None

    def uge_graph_table_slice(table_id, page):
        for t in uge_graph.get("tables", []):
            if t["id"] == table_id:
                count = max(1, (len(t["rows"]) + 7) // 8)
                index = min(max(0, int(page)), count - 1)
                value = {"id": t["id"], "name": t["name"], "columns": t["columns"], "rows": t["rows"][index * 8:(index + 1) * 8]}
                return {"value": uge_copy.deepcopy(value), "page": index, "pages": count}
        return {"value": None, "page": 0, "pages": 1}

    def uge_graph_panel(route, tab, page):
        value = uge_graph_public_state(route) if tab == "state" else uge_graph_interaction_view(route)
        raw = uge_json.dumps(value, ensure_ascii=False, indent=2)
        count = max(1, (len(raw) + UGE_GRAPH_PANEL_CHARS - 1) // UGE_GRAPH_PANEL_CHARS)
        index = min(max(0, int(page)), count - 1)
        return {"text": raw[index * UGE_GRAPH_PANEL_CHARS:(index + 1) * UGE_GRAPH_PANEL_CHARS], "page": index, "pages": count}

    def uge_graph_table_text_slice(table_id, row_page, text_page):
        # A row can itself contain very long text. Bound rendered text per screen.
        data = uge_graph_table_slice(table_id, row_page)
        raw = uge_json.dumps(data["value"], ensure_ascii=False, indent=2)
        count = max(1, (len(raw) + UGE_GRAPH_PANEL_CHARS - 1) // UGE_GRAPH_PANEL_CHARS)
        index = min(max(0, int(text_page)), count - 1)
        return {"text": raw[index * UGE_GRAPH_PANEL_CHARS:(index + 1) * UGE_GRAPH_PANEL_CHARS], "textPage": index, "textPages": count, "page": data["page"], "pages": data["pages"]}

    def uge_graph_literal(text):
        # substitute=False on all authored text prevents [] interpolation. Escape
        # braces as literal so markup/hyperlinks are never interpreted as tags.
        return str(text).replace("{", "{{")

default uge_graph_route = []
default uge_graph_save_revision = None

label start:
    $ uge_graph_route = [uge_graph["entry"]]
    $ uge_graph_save_revision = uge_graph["revision"]
    jump uge_graph_loop

label uge_graph_loop:
    call screen uge_graph_reader
    $ uge_graph_route = uge_graph_command(uge_graph_route, _return)
    jump uge_graph_loop

label after_load:
    if uge_graph_save_revision != uge_graph["revision"]:
        $ renpy.error("Incompatible UGE graph save revision")
    $ uge_graph_validate_route(uge_graph_route)
    return

screen uge_graph_reader():
    tag uge_graph_reader
    default tab = "story"
    default panel_page = 0
    default table_key = None
    default row_page = 0
    default choice_page = 0
    default table_list_page = 0
    $ view = uge_graph_reader_view(uge_graph_route)
    $ display = view["display"]
    add Solid("#131c24")
    frame:
        area (25, 20, 1230, 680)
        background Solid("#26333b")
        padding (20, 15)
        vbox:
            spacing 10
            text uge_graph_literal(uge_graph["title"]) substitute False size 30
            hbox:
                spacing 18
                textbutton "Story" action [SetScreenVariable("tab", "story"), SetScreenVariable("panel_page", 0)] id "graph_story"
                textbutton "State / RPG" action [SetScreenVariable("tab", "state"), SetScreenVariable("panel_page", 0)] id "graph_state"
                if view["hasInteraction"]:
                    textbutton "Notes / Evidence" action [SetScreenVariable("tab", "interaction"), SetScreenVariable("panel_page", 0)] id "graph_interaction"
                if uge_graph_tables():
                    textbutton "Tables" action [SetScreenVariable("tab", "tables"), SetScreenVariable("table_key", None), SetScreenVariable("row_page", 0), SetScreenVariable("panel_page", 0)] id "graph_tables"
                textbutton "Back" action Return(("back", None)) sensitive (len(uge_graph_route) > 1) id "graph_back"
                textbutton "Restart" action Return(("restart", None)) id "graph_restart"
                textbutton "Save" action FileSave(1, confirm=False) id "graph_save"
                textbutton "Load" action FileLoad(1, confirm=False) sensitive FileLoadable(1) id "graph_load"
                textbutton "Quit" action Quit(confirm=False)
            if tab == "story":
                viewport:
                    xfill True
                    ysize (300 if display["type"] == "choice" else 450)
                    scrollbars "vertical"
                    mousewheel True
                    draggable True
                    vbox:
                        spacing 12
                        text uge_graph_literal(display["sceneTitle"]) substitute False size 26
                        if display["speaker"]:
                            text uge_graph_literal(display["speaker"]) substitute False size 24
                        if display["type"] == "page":
                            text uge_graph_literal(display["text"]) substitute False size 25 id "graph_body"
                        elif display["type"] == "choice":
                            text "Choose a path."
                        elif display["type"] == "end":
                            text "End." id "graph_end"
                if len(uge_graph_route) >= UGE_GRAPH_MAX_HISTORY:
                    text "Route history limit reached. Back or restart."
                if display["type"] == "choice":
                    $ first_edge = min(choice_page * 3, ((len(view["edges"]) - 1) // 3) * 3)
                    $ first_edge = max(0, first_edge)
                    for index, edge in enumerate(view["edges"][first_edge:first_edge+3], first_edge):
                        button:
                            action Return(("edge", edge["action"]))
                            sensitive (len(uge_graph_route) < UGE_GRAPH_MAX_HISTORY)
                            id ("graph_edge_" + str(index))
                            text uge_graph_literal(edge["label"]) substitute False size 22
                    if len(view["edges"]) > 3:
                        hbox:
                            spacing 12
                            textbutton "Previous choices" action SetScreenVariable("choice_page", max(0, first_edge // 3 - 1)) sensitive (first_edge > 0)
                            textbutton "Next choices" action SetScreenVariable("choice_page", first_edge // 3 + 1) sensitive (first_edge + 3 < len(view["edges"]))
                elif view["edges"]:
                    textbutton "Next" action Return(("edge", view["edges"][0]["action"])) sensitive (len(uge_graph_route) < UGE_GRAPH_MAX_HISTORY) id "graph_edge_0"
            elif tab == "state" or tab == "interaction":
                $ panel = uge_graph_panel(uge_graph_route, tab, panel_page)
                hbox:
                    spacing 10
                    textbutton "Previous" action SetScreenVariable("panel_page", max(0, panel["page"] - 1)) sensitive (panel["page"] > 0)
                    text ("%s / %s" % (panel["page"] + 1, panel["pages"]))
                    textbutton "Next panel" action SetScreenVariable("panel_page", panel["page"] + 1) sensitive (panel["page"] + 1 < panel["pages"])
                viewport:
                    xfill True
                    ysize 490
                    scrollbars "vertical"
                    mousewheel True
                    draggable True
                    text uge_graph_literal(panel["text"]) substitute False id "graph_panel"
            elif tab == "tables":
                if table_key is None:
                    $ available_tables = uge_graph_tables()
                    $ first_table = max(0, min(table_list_page * 7, ((len(available_tables)-1)//7)*7))
                    for index, table in enumerate(available_tables[first_table:first_table+7], first_table):
                        button:
                            action [SetScreenVariable("table_key", table["id"]), SetScreenVariable("row_page", 0), SetScreenVariable("panel_page", 0)]
                            id ("graph_table_" + str(index))
                            text uge_graph_literal(table["name"] + " (" + table["id"] + ")") substitute False size 22
                    if len(available_tables) > 7:
                        hbox:
                            spacing 12
                            textbutton "Previous tables" action SetScreenVariable("table_list_page", max(0, first_table//7-1)) sensitive (first_table > 0)
                            textbutton "Next tables" action SetScreenVariable("table_list_page", first_table//7+1) sensitive (first_table+7 < len(available_tables))
                else:
                    $ panel = uge_graph_table_text_slice(table_key, row_page, panel_page)
                    hbox:
                        spacing 10
                        textbutton "Table list" action SetScreenVariable("table_key", None)
                        textbutton "Previous rows" action [SetScreenVariable("row_page", max(0, panel["page"] - 1)), SetScreenVariable("panel_page", 0)] sensitive (panel["page"] > 0)
                        text ("Rows %s / %s" % (panel["page"] + 1, panel["pages"]))
                        textbutton "Next rows" action [SetScreenVariable("row_page", panel["page"] + 1), SetScreenVariable("panel_page", 0)] sensitive (panel["page"] + 1 < panel["pages"])
                        textbutton "Previous text" action SetScreenVariable("panel_page", max(0, panel["textPage"] - 1)) sensitive (panel["textPage"] > 0)
                        text ("Text %s / %s" % (panel["textPage"] + 1, panel["textPages"]))
                        textbutton "Next text" action SetScreenVariable("panel_page", panel["textPage"] + 1) sensitive (panel["textPage"] + 1 < panel["textPages"])
                    viewport:
                        xfill True
                        ysize 490
                        scrollbars "vertical"
                        mousewheel True
                        draggable True
                        text uge_graph_literal(panel["text"]) substitute False id "graph_table_panel"
`;
function shell(graph){
 // Data values never become executable source; project/revision are constrained safe IDs.
 const path='UGE-'+graph.projectId+'-'+graph.revision;if(!/^[a-zA-Z0-9_-]+$/.test(path))throw Error('Ren’Py Graph save namespace invalid');
 return `define config.name = "Universal Game Editor Narrative Graph"
define config.version = "UGE-graph1"
define config.save_directory = ${JSON.stringify(path)}
define config.screen_width = 1280
define config.screen_height = 720

screen main_menu():
    tag menu
    add Solid("#131c24")
    vbox:
        pos (80, 100)
        spacing 16
        text "Universal Game Editor Narrative Graph" size 32
        textbutton "Start" action Start()
        textbutton "Load" action FileLoad(1, confirm=False) sensitive FileLoadable(1)
        textbutton "Quit" action Quit(confirm=False)
`;
}
function compile(p){
 const g=buildGraph(p);
 return {'game/uge_graph.json':JSON.stringify(g),'game/uge_graph_runtime.rpy':RUNTIME,'game/uge_graph_shell.rpy':shell(g),'README.txt':'Universal Game Editor: isolated RenPy narrative graph project. Exact authored core route nodes include RPG transactions, interaction projections and typed table data. No audiovisual cues or free-form runtime rule editing. Extract to a new folder and open in RenPy SDK (not included). Use only trusted native save files; revisions are isolated.\n'};
}
return {preflight,buildGraph,compile,MAX_GRAPH_BYTES,MAX_HISTORY};
});
