#!/usr/bin/env python3
"""Erzeugt die Grafana-Dashboards unter ../dashboards/.

Aufruf:  python3 tools/build_dashboards.py
Grafana liest die Dateien automatisch neu ein (Provisioning, ca. 10 s).
"""
import json
import pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "dashboards"
DS = {"type": "prometheus", "uid": "vm"}

YELLOW, BLUE, GREEN, GREY, RED, ORANGE, PURPLE = "#F2C744", "#3D8BD9", "#8CC63F", "#8E8E93", "#E02F44", "#FF9830", "#A352CC"
HB = 'homebridge_characteristic'


# ---------------------------------------------------------------- Bausteine
class Board:
    def __init__(self, uid, title, tags, refresh="10s", time_from="now-24h", time_to="now"):
        self.d = {
            "uid": uid, "title": title, "tags": tags, "editable": True, "schemaVersion": 39,
            "time": {"from": time_from, "to": time_to}, "refresh": refresh, "timezone": "browser",
            "graphTooltip": 1, "panels": [], "templating": {"list": []},
            "links": [{"type": "dashboards", "tags": ["haus"], "asDropdown": False, "title": "Haus", "includeVars": False, "keepTime": True}],
        }
        self.y = 0
        self.x = 0
        self.row_h = 0
        self.id = 1

    def var(self, name, label, query, multi=True, include_all=True, regex=""):
        self.d["templating"]["list"].append({
            "name": name, "label": label, "type": "query", "datasource": DS,
            "query": {"query": query, "refId": "v"}, "definition": query, "refresh": 2,
            "multi": multi, "includeAll": include_all, "current": {"text": "All", "value": "$__all"} if include_all else {},
            "regex": regex, "sort": 1,
        })

    def row(self, title, collapsed=False):
        self.newline()
        self.d["panels"].append({"type": "row", "title": title, "collapsed": collapsed, "id": self.id,
                                 "gridPos": {"x": 0, "y": self.y, "w": 24, "h": 1}, "panels": []})
        self.id += 1
        self.y += 1

    def newline(self):
        if self.x:
            self.y += self.row_h
            self.x = 0
            self.row_h = 0

    def add(self, p, w, h):
        if self.x + w > 24:
            self.newline()
        p["id"] = self.id
        self.id += 1
        p["gridPos"] = {"x": self.x, "y": self.y, "w": w, "h": h}
        p.setdefault("datasource", DS)
        self.d["panels"].append(p)
        self.x += w
        self.row_h = max(self.row_h, h)
        return p

    def place(self, p, x, y, w, h):
        p["id"] = self.id
        self.id += 1
        p["gridPos"] = {"x": x, "y": y, "w": w, "h": h}
        p.setdefault("datasource", DS)
        self.d["panels"].append(p)
        return p

    def save(self, filename):
        OUT.mkdir(exist_ok=True)
        (OUT / filename).write_text(json.dumps(self.d, indent=2, ensure_ascii=False) + "\n")
        print("geschrieben:", filename)


def t(expr, legend="", ref="A", instant=False, interval=None, hide=False):
    q = {"refId": ref, "datasource": DS, "expr": expr, "legendFormat": legend or "__auto",
         "range": not instant, "instant": instant, "editorMode": "code"}
    if interval:
        q["interval"] = interval
    if hide:
        q["hide"] = True
    return q


def thresholds(*steps):
    """steps: (farbe, ab_wert) – erster Wert None = Basis"""
    return {"mode": "absolute", "steps": [{"color": c, "value": v} for c, v in steps]}


def fixed(color):
    return {"mode": "fixed", "fixedColor": color}


def stat(title, targets, unit="none", decimals=None, color=None, thr=None, text_mode="auto",
         graph=False, time_from=None, mappings=None, desc="", orientation="auto", calc="lastNotNull", min_=None, max_=None):
    p = {
        "type": "stat", "title": title, "description": desc, "targets": targets,
        "options": {"reduceOptions": {"calcs": [calc], "fields": "", "values": False},
                    "colorMode": "background" if (thr or color) else "value", "graphMode": "area" if graph else "none",
                    "textMode": text_mode, "justifyMode": "center", "orientation": orientation, "wideLayout": True,
                    "showPercentChange": False},
        "fieldConfig": {"defaults": {"unit": unit, "color": color or {"mode": "thresholds"},
                                     "thresholds": thr or thresholds(("text", None)), "mappings": mappings or [], "noValue": "–"},
                        "overrides": []},
    }
    if decimals is not None:
        p["fieldConfig"]["defaults"]["decimals"] = decimals
    if min_ is not None:
        p["fieldConfig"]["defaults"]["min"] = min_
    if max_ is not None:
        p["fieldConfig"]["defaults"]["max"] = max_
    if time_from:
        p["timeFrom"] = time_from
        p["hideTimeOverride"] = True
    return p


def series(title, targets, unit="none", overrides=None, draw="line", fill=10, stack=False, decimals=None,
           legend_calcs=None, time_from=None, interval=None, min_=None, max_=None, thr=None, thr_style="off",
           desc="", gradient="opacity", line=2, legend="bottom"):
    p = {
        "type": "timeseries", "title": title, "description": desc, "targets": targets,
        "options": {"legend": {"displayMode": "table" if legend_calcs else "list", "placement": legend,
                               "calcs": legend_calcs or [], "showLegend": True},
                    "tooltip": {"mode": "multi", "sort": "desc"}},
        "fieldConfig": {"defaults": {
            "unit": unit, "color": {"mode": "palette-classic"},
            "custom": {"drawStyle": draw, "lineWidth": line, "fillOpacity": fill, "gradientMode": gradient,
                       "showPoints": "never", "spanNulls": 120000, "lineInterpolation": "smooth" if draw == "line" else "linear",
                       "stacking": {"mode": "normal" if stack else "none", "group": "A"},
                       "barAlignment": -1 if draw == "bars" else 0,
                       "thresholdsStyle": {"mode": thr_style}, "axisSoftMin": 0 if min_ == 0 else None},
            "thresholds": thr or thresholds(("green", None))},
            "overrides": overrides or []},
    }
    d = p["fieldConfig"]["defaults"]
    if decimals is not None:
        d["decimals"] = decimals
    if min_ is not None:
        d["min"] = min_
    if max_ is not None:
        d["max"] = max_
    if time_from:
        p["timeFrom"] = time_from
    if interval:
        p["interval"] = interval
    return p


def color_override(name, color, extra=None):
    props = [{"id": "color", "value": fixed(color)}]
    for k, v in (extra or {}).items():
        props.append({"id": k, "value": v})
    return {"matcher": {"id": "byName", "options": name}, "properties": props}


def timeline(title, targets, mappings, thr=None, desc="", row_height=0.8):
    return {
        "type": "state-timeline", "title": title, "description": desc, "targets": targets,
        "options": {"showValue": "never", "mergeValues": True, "rowHeight": row_height, "alignValue": "left",
                    "legend": {"showLegend": True, "displayMode": "list", "placement": "bottom"}, "tooltip": {"mode": "single"}},
        "fieldConfig": {"defaults": {"mappings": mappings, "custom": {"fillOpacity": 80, "lineWidth": 0},
                                     **({"color": {"mode": "thresholds"}, "thresholds": thr} if thr else {})}, "overrides": []},
    }


def bargauge(title, targets, unit="percent", thr=None, min_=0, max_=100, desc="", decimals=0, sort=True):
    return {
        "type": "bargauge", "title": title, "description": desc, "targets": targets,
        "options": {"displayMode": "gradient", "orientation": "horizontal", "showUnfilled": True, "valueMode": "color",
                    "namePlacement": "left", "sizing": "manual", "minVizHeight": 16, "maxVizHeight": 22,
                    "reduceOptions": {"calcs": ["lastNotNull"], "fields": "", "values": False}},
        "fieldConfig": {"defaults": {"unit": unit, "min": min_, "max": max_, "decimals": decimals,
                                     "color": {"mode": "thresholds"}, "thresholds": thr or thresholds((GREEN, None))},
                        "overrides": []},
        "transformations": [{"id": "sortBy", "options": {"sort": [{"field": "Value", "desc": False}]}}] if sort else [],
    }


def table(title, targets, overrides=None, transformations=None, desc="", unit=None):
    for q in targets:
        q["format"] = "table"
    return {
        "type": "table", "title": title, "description": desc, "targets": targets,
        "options": {"showHeader": True, "cellHeight": "sm", "footer": {"show": False}},
        "fieldConfig": {"defaults": {"custom": {"align": "auto", "cellOptions": {"type": "auto"}}, **({"unit": unit} if unit else {})},
                        "overrides": overrides or []},
        "transformations": transformations or [],
    }


def text(title, md, mode="markdown"):
    return {"type": "text", "title": title, "options": {"mode": mode, "content": md}}


def bool_map(on_text, off_text, on_color, off_color):
    return [{"type": "value", "options": {"1": {"text": on_text, "color": on_color, "index": 0},
                                          "0": {"text": off_text, "color": off_color, "index": 1}}}]


ENERGY = "/3600000"  # W·s -> kWh


def kwh(metric, rng="$__range", meter=False):
    """kWh im Zeitraum. PV und Hausverbrauch kommen aus den geeichten sonnen-Zählern (Zählerstand-Differenz),
    Netz und Batterie werden aus der Leistung integriert (dafür gibt es keinen Zähler)."""
    meter = METERS.get(metric) if meter else None
    if meter:
        return f"sum(max_over_time({meter}[{rng}]) - min_over_time({meter}[{rng}]))"
    return f"sum(integrate({metric}[{rng}])){ENERGY}"


METER_PV = 'sonnen_meter{direction="production",deviceid="0",field="kwh_imported"}'
METER_HOUSE = 'sonnen_meter{direction="consumption",deviceid="1",field="kwh_imported"}'
METERS = {"sonnen_production_watts": METER_PV, "sonnen_consumption_watts": METER_HOUSE}


# ======================================================= 1. Solar & Batterie
def solar():
    b = Board("haus-solar", "Solar & Batterie", ["haus", "energie"], refresh="10s", time_from="now/d")

    # --- Energiefluss live (Canvas, angelehnt an mysonnen "Energiefluss live")
    def circle(name, field, color, top, left, size=130):
        return {"type": "ellipse", "name": name, "constraint": {"horizontal": "left", "vertical": "top"},
                "placement": {"top": top, "left": left, "width": size, "height": size, "rotation": 0},
                "config": {"text": {"mode": "fixed", "fixed": ""}, "color": {"fixed": color},
                           "size": 22, "align": "center", "valign": "middle"},
                "background": {"color": {"fixed": "transparent"}},
                "border": {"color": {"fixed": color}, "width": 3, "radius": 65}}

    def label(name, txt, color, top, left, width=130, size=14, field=None, height=22):
        return {"type": "text", "name": name, "constraint": {"horizontal": "left", "vertical": "top"},
                "placement": {"top": top, "left": left, "width": width, "height": height, "rotation": 0},
                "config": {"text": {"mode": "field", "field": field} if field else {"mode": "fixed", "fixed": txt},
                           "color": {"fixed": color}, "size": size, "align": "center", "valign": "middle"},
                "background": {"color": {"fixed": "transparent"}}, "border": {"color": {"fixed": "transparent"}}}

    def icon(name, path, color, top, left):
        return {"type": "icon", "name": name, "constraint": {"horizontal": "left", "vertical": "top"},
                "placement": {"top": top, "left": left, "width": 26, "height": 26, "rotation": 0},
                "config": {"path": {"mode": "fixed", "fixed": path}, "fill": {"fixed": color}},
                "background": {"color": {"fixed": "transparent"}}, "border": {"color": {"fixed": "transparent"}}}

    def line(name, top, left, w, h, color, field=None):
        # dünne Rechtecke als Leitungen; Farbe optional über Feld (aktiv = farbig)
        return {"type": "rectangle", "name": name, "constraint": {"horizontal": "left", "vertical": "top"},
                "placement": {"top": top, "left": left, "width": w, "height": h, "rotation": 0},
                "config": {"text": {"mode": "fixed", "fixed": ""}, "color": {"fixed": "transparent"}, "size": 1, "align": "center", "valign": "middle"},
                "background": {"color": {"field": field, "fixed": color} if field else {"fixed": color}},
                "border": {"color": {"fixed": "transparent"}}}

    # Mittelpunkt des Kreuzes: x=345, y=245 (Panel ca. 690x500 px)
    cx, cy, S = 345, 245, 130
    elements = [
        line("Leitung PV", 145, cx - 2, 4, cy - 145, "#5a5a5a", "Fluss PV"),
        line("Leitung Haus", cy - 2, 175, cx - 175, 4, "#5a5a5a", "Fluss Haus"),
        line("Leitung Batterie", cy - 2, cx, 515 - cx, 4, "#5a5a5a", "Fluss Batterie"),
        line("Leitung Netz", cy, cx - 2, 4, 345 - cy, "#5a5a5a", "Fluss Netz"),
        circle("Erzeugung", "Erzeugung", YELLOW, 15, cx - S // 2),
        circle("Verbrauch", "Verbrauch", BLUE, cy - S // 2, 45),
        circle("Batterie", "Batterie", GREEN, cy - S // 2, 515),
        circle("Netz", "Netz", "#b0b0b0", 345, cx - S // 2),
        icon("i-pv", "img/icons/unicons/sun.svg", YELLOW, 35, cx - 13),
        icon("i-haus", "img/icons/unicons/home-alt.svg", BLUE, cy - 50, 45 + S // 2 - 13),
        icon("i-bat", "img/icons/unicons/battery-bolt.svg", GREEN, cy - 50, 515 + S // 2 - 13),
        icon("i-netz", "img/icons/unicons/bolt-alt.svg", "#b0b0b0", 365, cx - 13),
        label("v-pv", "", YELLOW, 15 + 50, cx - S // 2, field="Erzeugung", size=22, height=32),
        label("v-haus", "", BLUE, cy - 15, 45, field="Verbrauch", size=22, height=32),
        label("v-bat", "", GREEN, cy - 15, 515, field="Batterie", size=22, height=32),
        label("v-netz", "", "#d0d0d0", 345 + 50, cx - S // 2, field="Netz", size=22, height=32),
        label("l-pv", "Erzeugung", YELLOW, 15 + 88, cx - S // 2),
        label("l-haus", "Verbrauch", BLUE, cy + 23, 45),
        label("l-bat", "", GREEN, cy + 23, 515, field="Batteriestatus"),
        label("l-soc", "", GREEN, cy + 42, 515, field="Ladestand", size=13),
        label("l-netz", "", "#b0b0b0", 345 + 88, cx - S // 2, field="Netzrichtung"),
    ]
    flow_map = [{"type": "value", "options": {"1": {"index": 0}, "0": {"index": 1}}}]
    canvas = {
        "type": "canvas", "title": "Energiefluss live",
        "targets": [
            t("sonnen_production_watts", "Erzeugung", "A", instant=True),
            t("sonnen_consumption_watts", "Verbrauch", "B", instant=True),
            t("abs(sonnen_battery_power_watts)", "Batterie", "C", instant=True),
            t("abs(sonnen_grid_feedin_watts)", "Netz", "D", instant=True),
            t("sonnen_battery_power_watts", "Batteriestatus", "E", instant=True),
            t("sonnen_soc_percent", "Ladestand", "F", instant=True),
            t("sonnen_grid_feedin_watts", "Netzrichtung", "G", instant=True),
            t("(sonnen_production_watts > bool 20)", "Fluss PV", "H", instant=True),
            t("(sonnen_consumption_watts > bool 20)", "Fluss Haus", "I", instant=True),
            t("(abs(sonnen_battery_power_watts) > bool 20)", "Fluss Batterie", "J", instant=True),
            t("(abs(sonnen_grid_feedin_watts) > bool 20)", "Fluss Netz", "K", instant=True),
        ],
        "options": {"inlineEditing": False, "showAdvancedTypes": True, "panZoom": False, "infinitePan": False,
                    "root": {"type": "frame", "name": "root", "elements": elements,
                             "background": {"color": {"fixed": "transparent"}}, "border": {"color": {"fixed": "transparent"}},
                             "constraint": {"horizontal": "left", "vertical": "top"}}},
        "fieldConfig": {"defaults": {"unit": "watt", "decimals": 1, "color": {"mode": "fixed", "fixedColor": "text"}},
                        "overrides": [
                            {"matcher": {"id": "byName", "options": "Ladestand"}, "properties": [{"id": "unit", "value": "percent"}, {"id": "decimals", "value": 0}]},
                            {"matcher": {"id": "byName", "options": "Batteriestatus"}, "properties": [{"id": "mappings", "value": [
                                {"type": "range", "options": {"from": 20, "to": 1e9, "result": {"text": "entlädt", "index": 0}}},
                                {"type": "range", "options": {"from": -1e9, "to": -20, "result": {"text": "lädt", "index": 1}}},
                                {"type": "range", "options": {"from": -20, "to": 20, "result": {"text": "sonnenBatterie", "index": 2}}}]}]},
                            {"matcher": {"id": "byName", "options": "Netzrichtung"}, "properties": [{"id": "mappings", "value": [
                                {"type": "range", "options": {"from": 20, "to": 1e9, "result": {"text": "Netz · Einspeisung", "index": 0}}},
                                {"type": "range", "options": {"from": -1e9, "to": -20, "result": {"text": "Netz · Bezug", "index": 1}}},
                                {"type": "range", "options": {"from": -20, "to": 20, "result": {"text": "Netz", "index": 2}}}]}]},
                        ] + [{"matcher": {"id": "byName", "options": n}, "properties": [
                            {"id": "mappings", "value": flow_map}, {"id": "unit", "value": "none"},
                            {"id": "color", "value": {"mode": "thresholds"}},
                            {"id": "thresholds", "value": thresholds(("#4a4a4a", None), (c, 1))}]}
                            for n, c in (("Fluss PV", YELLOW), ("Fluss Haus", BLUE), ("Fluss Batterie", GREEN), ("Fluss Netz", "#b0b0b0"))]},
    }
    b.add(canvas, 10, 15)

    # --- rechte Seite: aktuelle Werte und heute
    soc = {
        "type": "gauge", "title": "Ladestand Batterie", "targets": [t("sonnen_soc_percent", "Ladestand", instant=True)],
        "options": {"reduceOptions": {"calcs": ["lastNotNull"], "fields": "", "values": False}, "showThresholdMarkers": False,
                    "showThresholdLabels": False, "minVizHeight": 75},
        "fieldConfig": {"defaults": {"unit": "percent", "min": 0, "max": 100, "decimals": 0, "color": {"mode": "thresholds"},
                                     "thresholds": thresholds((RED, None), (ORANGE, 15), (GREEN, 40))}, "overrides": []},
    }
    sub = []
    sub.append((stat("Erzeugung", [t("sonnen_production_watts", instant=True)], "watt", 1, fixed(YELLOW)), 4, 4))
    sub.append((stat("Verbrauch", [t("sonnen_consumption_watts", instant=True)], "watt", 2, fixed(BLUE)), 4, 4))
    sub.append((stat("Netz ±", [t("sonnen_grid_feedin_watts", instant=True)], "watt", 2,
                     thr=thresholds((GREY, None), (GREEN, 20))), 4, 4))
    # Heute
    today = "now/d"
    sub.append((stat("PV heute", [t(kwh("sonnen_production_watts", meter=False), instant=True)], "kwatth", 1, fixed(YELLOW), time_from=today), 3, 4))
    sub.append((stat("Verbrauch heute", [t(kwh("sonnen_consumption_watts", meter=False), instant=True)], "kwatth", 1, fixed(BLUE), time_from=today), 3, 4))
    sub.append((stat("Bezug heute", [t(kwh("sonnen_grid_import_watts", meter=False), instant=True)], "kwatth", 1, fixed(GREY), time_from=today), 3, 4))
    sub.append((stat("Einspeis. heute", [t(kwh("sonnen_grid_export_watts", meter=False), instant=True)], "kwatth", 1, fixed("#6e9f2a"), time_from=today), 3, 4))
    aut_thr = thresholds((RED, None), (ORANGE, 0.3), (GREEN, 0.6))
    sub.append((stat("Autarkie heute", [t(f"clamp_min(1 - ({kwh('sonnen_grid_import_watts', meter=False)}) / ({kwh('sonnen_consumption_watts', meter=False)}), 0)", instant=True)],
                     "percentunit", 0, thr=aut_thr, time_from=today,
                     desc="Anteil des Verbrauchs, der nicht aus dem Netz kam (PV + Batterie)."), 3, 4))
    sub.append((stat("Eigenverbrauch heute", [t(f"clamp_min(1 - ({kwh('sonnen_grid_export_watts', meter=False)}) / ({kwh('sonnen_production_watts', meter=False)}), 0)", instant=True)],
                     "percentunit", 0, thr=aut_thr, time_from=today,
                     desc="Anteil der PV-Erzeugung, der im Haus/der Batterie blieb."), 3, 4))
    # Layout rechts neben dem Canvas (x 10–24, Höhe 15)
    layout = [(soc, 10, 0, 5, 7)]
    layout += [(sub[i][0], 15 + 3 * i, 0, 3, 7) for i in range(3)]
    layout += [(sub[3 + i][0], x, 7, w, 4) for i, (x, w) in enumerate(((10, 4), (14, 4), (18, 3), (21, 3)))]
    layout += [(sub[7][0], 10, 11, 7, 4), (sub[8][0], 17, 11, 7, 4)]
    for p, x, y, w, h in layout:
        b.place(p, x, y, w, h)
    b.x, b.y, b.row_h = 0, 15, 0

    # --- Verlauf wie mysonnen "Auswertung"
    b.row("Verlauf")
    ov = [
        color_override("Erzeugung", YELLOW, {"custom.fillOpacity": 35}),
        color_override("Verbrauch", BLUE, {"custom.fillOpacity": 0, "custom.lineWidth": 2}),
        color_override("Batterie laden", GREEN, {"custom.fillOpacity": 25, "custom.transform": "negative-Y"}),
        color_override("Batterie entladen", "#56A64B", {"custom.fillOpacity": 25}),
        color_override("Netzbezug", GREY, {"custom.fillOpacity": 20}),
        color_override("Einspeisung", "#6e9f2a", {"custom.fillOpacity": 20, "custom.transform": "negative-Y"}),
        color_override("Wallbox", PURPLE, {"custom.fillOpacity": 0, "custom.lineWidth": 2, "custom.lineStyle": {"fill": "dash", "dash": [6, 4]}}),
    ]
    b.add(series("Leistung", [
        t("sonnen_production_watts", "Erzeugung", "A"),
        t("sonnen_consumption_watts", "Verbrauch", "B"),
        t("sonnen_battery_charge_watts", "Batterie laden", "C"),
        t("sonnen_battery_discharge_watts", "Batterie entladen", "D"),
        t("sonnen_grid_import_watts", "Netzbezug", "E"),
        t("sonnen_grid_export_watts", "Einspeisung", "F"),
        t("sum(sonnen_wallbox_watts)", "Wallbox", "G"),
    ], "watt", ov, fill=20, legend_calcs=["max", "mean"], desc="Laden und Einspeisung werden nach unten gezeichnet."), 24, 10)
    b.add(series("Ladestand Batterie", [t("sonnen_soc_percent", "Ladestand (USOC)")], "percent",
                 [color_override("Ladestand (USOC)", GREEN, {"custom.fillOpacity": 30})], min_=0, max_=100), 12, 7)
    b.add(series("Autarkie (gleitend 1 h)", [
        t("clamp_min(1 - avg_over_time(sonnen_grid_import_watts[1h]) / avg_over_time(sonnen_consumption_watts[1h]), 0)", "Autarkie")],
        "percentunit", [color_override("Autarkie", PURPLE, {"custom.fillOpacity": 20})], min_=0, max_=1), 12, 7)

    # --- Tageswerte (kWh je Tag)
    b.row("Energiebilanz pro Tag (letzte 30 Tage)")
    day_ov = [color_override("Erzeugung", YELLOW), color_override("Verbrauch", BLUE), color_override("Netzbezug", GREY),
              color_override("Einspeisung", "#6e9f2a"), color_override("Batterie geladen", GREEN), color_override("Batterie entladen", "#56A64B"), color_override("Wallbox", PURPLE)]
    p = series("kWh pro Tag", [
        t(kwh("sonnen_production_watts", "1d"), "Erzeugung", "A", interval="1d"),
        t(kwh("sonnen_consumption_watts", "1d"), "Verbrauch", "B", interval="1d"),
        t(kwh("sonnen_grid_import_watts", "1d"), "Netzbezug", "C", interval="1d"),
        t(kwh("sonnen_grid_export_watts", "1d"), "Einspeisung", "D", interval="1d"),
        t(kwh("sonnen_wallbox_watts", "1d"), "Wallbox", "E", interval="1d"),
    ], "kwatth", day_ov, draw="bars", fill=80, decimals=1, time_from="30d", legend_calcs=["sum", "mean"],
        desc="Tagesgrenzen in UTC (1 h Versatz zur Ortszeit).")
    p["fieldConfig"]["defaults"]["custom"]["barWidthFactor"] = 0.8
    b.add(p, 24, 9)

    # --- Wallbox (zwei sonnen-Zähler WM271)
    b.row("Wallbox")
    wb_map = bool_map("lädt", "bereit", PURPLE, GREY)
    p = stat("Status", [t("sonnen_wallbox_charging", "{{wallbox}}", instant=True)], mappings=wb_map, thr=thresholds((GREY, None)))
    p["options"]["textMode"] = "value_and_name"
    b.add(p, 6, 5)
    p = stat("Ladeleistung jetzt", [t("sonnen_wallbox_watts", "{{wallbox}}", instant=True)], "watt", 1, fixed(PURPLE))
    p["options"]["textMode"] = "value_and_name"
    b.add(p, 6, 5)
    b.add(stat("Geladen heute", [t(kwh("sonnen_wallbox_watts"), instant=True)], "kwatth", 1, fixed(PURPLE), time_from="now/d"), 4, 5)
    b.add(stat("Geladen diesen Monat", [t(kwh("sonnen_wallbox_watts"), instant=True)], "kwatth", 1, fixed(PURPLE), time_from="now/M"), 4, 5)
    p = stat("Zählerstand", [t("sonnen_wallbox_energy_kwh_total", "{{wallbox}}", instant=True)], "kwatth", 1, fixed(GREY),
             desc="Gesamtzählerstand der Wallbox-Zähler seit Inbetriebnahme.")
    p["options"]["textMode"] = "value_and_name"
    b.add(p, 4, 5)
    b.add(series("Ladeleistung & Solaranteil", [
        t("sonnen_wallbox_watts", "{{wallbox}}", "A"),
        t("sonnen_production_watts", "PV-Erzeugung", "B")], "watt", fill=25,
        overrides=[color_override("PV-Erzeugung", YELLOW, {"custom.fillOpacity": 10, "custom.lineWidth": 1}),
                   color_override("Wallbox 1", PURPLE), color_override("Wallbox 2", "#D683CE")],
        desc="Laden, während die Sonne scheint, spart Netzstrom."), 16, 8)
    b.add(series("Ladestrom je Phase", [t("sonnen_wallbox_phase_amperes", "{{wallbox}} {{phase}}")], "amp", fill=0, decimals=1), 8, 8)

    # --- Monat / Jahr
    b.row("Dieser Monat / dieses Jahr")
    for label_, tf in (("Monat", "now/M"), ("Jahr", "now/y")):
        b.add(stat(f"PV {label_}", [t(kwh("sonnen_production_watts"), instant=True)], "kwatth", 0, fixed(YELLOW), time_from=tf), 4, 4)
        b.add(stat(f"Verbrauch {label_}", [t(kwh("sonnen_consumption_watts"), instant=True)], "kwatth", 0, fixed(BLUE), time_from=tf), 4, 4)
        b.add(stat(f"Autarkie {label_}", [t(f"clamp_min(1 - ({kwh('sonnen_grid_import_watts')}) / ({kwh('sonnen_consumption_watts')}), 0)", instant=True)],
                   "percentunit", 0, thr=aut_thr, time_from=tf), 4, 4)

    # --- Zähler, Phasen, Akku
    b.row("Zähler & Akku (sonnen-API mit Token)")
    b.add(stat("PV-Zähler gesamt", [t(f"max({METER_PV})", instant=True)], "kwatth", 0, fixed(YELLOW),
               desc="Zählerstand des sonnen-Erzeugungszählers seit Inbetriebnahme."), 4, 4)
    b.add(stat("Verbrauchszähler gesamt", [t(f"max({METER_HOUSE})", instant=True)], "kwatth", 0, fixed(BLUE)), 4, 4)
    b.add(stat("Ladezyklen", [t('max(sonnen_battery_info{field="cyclecount"})', instant=True)], decimals=0, color=fixed(GREEN)), 4, 4)
    b.add(stat("Volle Ladekapazität", [t('max(sonnen_battery_info{field="fullchargecapacitywh"})', instant=True)], "watth", 1, fixed(GREEN),
               desc="Was der Speicher aktuell maximal aufnehmen kann. Sinkt langsam mit der Alterung."), 4, 4)
    b.add(stat("Zelltemperatur", [t('max(sonnen_battery_info{field="maximumcelltemperature"})', instant=True)], "celsius", 1,
               thr=thresholds((BLUE, None), (GREEN, 10), (ORANGE, 35), (RED, 45))), 4, 4)
    b.add(stat("Fehler-/Abschaltbits", [t("sum(sonnen_status_flags_active) or vector(0)", instant=True)], decimals=0,
               thr=thresholds((GREEN, None), (RED, 1)), desc="Gesetzte Bits in DC Shutdown Reason, System Validation, MISC Status, Microgrid."), 4, 4)
    p = stat("Komponenten", [t("sonnen_component_state", "{{component}}: {{state}}", instant=True),
                             t("sonnen_eclipse_status", "Leuchtring: {{status}}", "B", instant=True)],
             color=fixed(GREEN), text_mode="name")
    b.add(p, 12, 4)
    b.add(stat("Batteriemodule", [t("sonnen_battery_modules", instant=True)], decimals=0, color=fixed(GREY)), 4, 4)
    b.add(stat("Letzte Vollladung vor", [t("sonnen_seconds_since_full_charge", instant=True)], "dtdurations", color=fixed(GREY)), 8, 4)
    b.add(series("Hausverbrauch je Phase", [
        t('sonnen_meter{direction="consumption",deviceid="1",field="w_l1"}', "L1", "A"),
        t('sonnen_meter{direction="consumption",deviceid="1",field="w_l2"}', "L2", "B"),
        t('sonnen_meter{direction="consumption",deviceid="1",field="w_l3"}', "L3", "C")], "watt", fill=20, stack=True,
        legend_calcs=["lastNotNull", "max", "mean"]), 12, 8)
    b.add(series("Akku: Zelltemperatur & Kapazität", [
        t('sonnen_battery_info{field="maximumcelltemperature"}', "Zelle max °C", "A"),
        t('sonnen_battery_info{field="minimumcelltemperature"}', "Zelle min °C", "B"),
        t('sonnen_battery_info{field="fullchargecapacitywh"} / 1000', "Kapazität kWh", "C")], "none", fill=0,
        overrides=[{"matcher": {"id": "byName", "options": "Kapazität kWh"}, "properties": [
            {"id": "custom.axisPlacement", "value": "right"}, {"id": "color", "value": fixed(GREEN)}]}]), 12, 8)

    # --- Technik
    b.row("Technik", collapsed=False)
    b.add(stat("Netzbetrieb", [t("sonnen_on_grid", instant=True)], mappings=bool_map("OnGrid", "Inselbetrieb", GREEN, ORANGE)), 4, 4)
    b.add(stat("Batterie-API", [t("sonnen_up", instant=True)], mappings=bool_map("erreichbar", "nicht erreichbar", GREEN, RED)), 4, 4)
    b.add(stat("Restkapazität", [t("sonnen_remaining_capacity_wh", instant=True)], "watth", 1, fixed(GREEN)), 4, 4)
    b.add(stat("Notstrom-Reserve", [t("sonnen_backup_buffer_percent", instant=True)], "percent", 0, fixed(GREY)), 4, 4)
    b.add(stat("Netzfrequenz", [t("sonnen_grid_frequency_hz", instant=True)], "hertz", 3, fixed(GREY)), 4, 4)
    b.add(stat("Netzspannung", [t("sonnen_ac_voltage_volts", instant=True)], "volt", 0, fixed(GREY)), 4, 4)
    b.add(series("Netzfrequenz", [t("sonnen_grid_frequency_hz", "Frequenz")], "hertz", decimals=3), 12, 6)
    b.add(series("Spannungen", [t("sonnen_ac_voltage_volts", "Netz (AC)"), t("sonnen_battery_voltage_volts", "Batterie (DC)", "B")], "volt"), 12, 6)
    return b


# ======================================================= 2. Raumtemperaturen
ROOM_T = "homebridge_room_temperature_celsius"
ROOM_H = "homebridge_room_humidity_percent"


def temperaturen():
    b = Board("haus-temperaturen", "Raumtemperaturen", ["haus", "klima"], refresh="1m", time_from="now-7d")
    b.var("raum", "Raum", f'label_values({ROOM_T}, room)')
    sel = f'max by (room) ({ROOM_T}{{room=~"$raum"}})'
    temp_thr = thresholds((PURPLE, None), (BLUE, 16), (GREEN, 19), (ORANGE, 24), (RED, 27))
    p = stat("Jetzt", [t(sel, "{{room}}", instant=True)], "celsius", 1, thr=temp_thr,
             desc="Je Raum der beste vorhandene Sensor: Netatmo > Wandthermostat > Heizkörperthermostat (mehrere gleichrangige werden gemittelt).")
    p["options"]["colorMode"] = "background_solid"
    p["options"]["textMode"] = "value_and_name"
    b.add(p, 24, 5)
    b.add(series("Temperaturverlauf je Raum", [t(sel, "{{room}}")], "celsius", decimals=1,
                 legend_calcs=["lastNotNull", "min", "max", "mean"], legend="right", fill=0), 24, 12)
    b.add(series("Tagesmittel", [t(f"avg_over_time(({sel})[1d:5m])", "{{room}}", interval="1d")], "celsius",
                 draw="bars", fill=70, decimals=1, time_from="30d"), 12, 9)
    tbl = table("Min / Max letzte 24 h", [
        t(f"min_over_time(({sel})[24h:1m])", "{{room}}", "Min", instant=True),
        t(f"max_over_time(({sel})[24h:1m])", "{{room}}", "Max", instant=True),
        t(sel, "{{room}}", "Aktuell", instant=True),
        t(f'max by (room, source) ({ROOM_T}{{room=~"$raum"}})', "", "Q", instant=True),
    ], unit="celsius", transformations=[
        {"id": "merge", "options": {}},
        {"id": "organize", "options": {"excludeByName": {"Time": True, "Value #Q": True},
                                       "indexByName": {"room": 0, "Value #Aktuell": 1, "Value #Min": 2, "Value #Max": 3, "source": 4},
                                       "renameByName": {"room": "Raum", "Value #Min": "Min 24 h", "Value #Max": "Max 24 h", "Value #Aktuell": "Aktuell", "source": "Sensor"}}},
    ])
    tbl["fieldConfig"]["defaults"]["decimals"] = 1
    b.add(tbl, 12, 9)

    b.row("Heizung (Homematic IP)")
    b.var("thermostat", "Thermostat", f'label_values({HB}{{characteristic="TargetTemperature"}}, label)')
    th = 'label=~"$thermostat"'
    b.add(series("Soll- und Ist-Temperatur", [
        t(f'max by (label) ({HB}{{characteristic="CurrentTemperature", service_type="Thermostat", {th}}})', "{{label}} ist", "A"),
        t(f'max by (label) ({HB}{{characteristic="TargetTemperature", {th}}})', "{{label}} soll", "B"),
    ], "celsius", [{"matcher": {"id": "byRegexp", "options": ".* soll"},
                    "properties": [{"id": "custom.lineStyle", "value": {"fill": "dash", "dash": [8, 6]}}, {"id": "custom.lineWidth", "value": 1}]}],
        fill=0, decimals=1, legend="right"), 16, 10)
    b.add(bargauge("Ventilöffnung jetzt", [t(f'max by (label) ({HB}{{characteristic="ValvePosition", {th}}})', "{{label}}", instant=True)],
                   thr=thresholds((GREY, None), (ORANGE, 1), (RED, 70)), sort=False), 8, 10)
    b.add(series("Ventilöffnung", [t(f'max by (label) ({HB}{{characteristic="ValvePosition", {th}}})', "{{label}}")],
                 "percent", min_=0, max_=100, fill=0, line=1, legend="right",
                 desc="Wie weit die Heizkörperventile offen sind, ein gutes Maß für den Wärmebedarf je Raum."), 24, 8)
    b.add(timeline("Heizbetrieb", [t(f'max by (label) ({HB}{{characteristic="CurrentHeatingCoolingState", {th}}})', "{{label}}")],
                   [{"type": "value", "options": {"0": {"text": "aus", "color": "#3a3a3a"}, "1": {"text": "heizt", "color": ORANGE},
                                                  "2": {"text": "kühlt", "color": BLUE}}}]), 24, 10)

    b.row("Luftfeuchtigkeit")
    b.add(series("Relative Luftfeuchte je Raum", [t(f"max by (room) ({ROOM_H})", "{{room}}")], "humidity", decimals=0, fill=0,
                 thr=thresholds(("transparent", None), ("rgba(224,47,68,0.15)", 65)), thr_style="area",
                 legend_calcs=["lastNotNull", "max"], legend="right",
                 desc="Über 65 % steigt das Schimmelrisiko (rot hinterlegt)."), 24, 9)
    return b


# ======================================================= 3. Sicherheit
CAMS = 'plugin=~".*(ezviz|blink).*"'


def sicherheit():
    b = Board("haus-sicherheit", "Sicherheit", ["haus", "sicherheit"], refresh="10s", time_from="now-24h")
    alarm_thr = thresholds((GREEN, None), (RED, 1))
    b.add(stat("Rauchmelder (9 + CO)", [t(f'max({HB}{{characteristic=~"SmokeDetected|CarbonMonoxideDetected"}}) or vector(0)', instant=True)],
               thr=alarm_thr, mappings=bool_map("ALARM", "alles ruhig", RED, GREEN)), 4, 4)
    b.add(stat("Hochwassersensor", [t(f'max({HB}{{characteristic="LeakDetected", label="Hochwassersensor"}}) or vector(0)', instant=True)],
               thr=alarm_thr, mappings=bool_map("WASSER", "trocken", RED, GREEN)), 4, 4)
    b.add(stat("Fenster/Türen offen", [t(f'sum({HB}{{characteristic="ContactSensorState", service_type="ContactSensor", room!=""}}) or vector(0)', instant=True)],
               decimals=0, thr=thresholds((GREEN, None), (ORANGE, 1))), 4, 4)
    b.add(stat("Türschloss Flur", [t(f'max({HB}{{characteristic="LockCurrentState"}})', instant=True)],
               mappings=[{"type": "value", "options": {"0": {"text": "offen", "color": ORANGE}, "1": {"text": "verriegelt", "color": GREEN},
                                                       "2": {"text": "Störung", "color": RED}, "3": {"text": "unbekannt", "color": GREY}}}], thr=thresholds((GREY, None))), 4, 4)
    b.add(stat("Garagentor", [t(f'max({HB}{{characteristic="CurrentDoorState"}})', instant=True)],
               mappings=[{"type": "value", "options": {"0": {"text": "offen", "color": ORANGE}, "1": {"text": "zu", "color": GREEN},
                                                       "2": {"text": "öffnet", "color": ORANGE}, "3": {"text": "schließt", "color": ORANGE}, "4": {"text": "gestoppt", "color": RED}}}],
               thr=thresholds((GREY, None))), 4, 4)
    b.add(stat("Bewegung jetzt", [t(f'sum({HB}{{characteristic="MotionDetected", {CAMS}}}) or vector(0)', instant=True)],
               decimals=0, thr=thresholds((GREEN, None), (ORANGE, 1)), desc="Anzahl Kameras, die gerade Bewegung melden."), 4, 4)

    sec_map = [{"type": "value", "options": {
        "0": {"text": "Zuhause", "color": BLUE}, "1": {"text": "Abwesend (scharf)", "color": GREEN},
        "2": {"text": "Nacht", "color": PURPLE}, "3": {"text": "unscharf", "color": GREY}, "4": {"text": "AUSGELÖST", "color": RED}}}]
    p = stat("Alarmsysteme", [t(f'max by (bridge) ({HB}{{characteristic="SecuritySystemCurrentState"}})', "{{bridge}}", instant=True)],
             thr=thresholds((GREY, None)), mappings=sec_map)
    p["options"]["textMode"] = "value_and_name"
    b.add(p, 12, 5)
    b.add(timeline("Alarmsysteme im Verlauf", [t(f'max by (bridge) ({HB}{{characteristic="SecuritySystemCurrentState"}})', "{{bridge}}")],
                   sec_map), 12, 5)

    b.row("Kameras")
    mot = f'max by (room) ({HB}{{characteristic="MotionDetected", {CAMS}}})'
    b.add(timeline("Bewegung je Kamera", [t(mot, "{{room}}")], bool_map("Bewegung", "ruhig", ORANGE, "#2b2b2b")), 16, 9)
    b.add(bargauge("Bewegungen letzte 24 h", [t(f"increases_over_time(({mot})[24h:30s])", "{{room}}", instant=True)],
                   unit="none", min_=0, max_=None, thr=thresholds((BLUE, None)), sort=False), 8, 9)
    cam = table("Kamera-Status", [
        t(f'max by (label, bridge) ({HB}{{characteristic="HomeKitCameraActive"}})', "", "A", instant=True),
        t(f'max by (label, bridge) ({HB}{{characteristic="EventSnapshotsActive"}})', "", "B", instant=True),
    ], transformations=[{"id": "merge", "options": {}},
                        {"id": "organize", "options": {"excludeByName": {"Time": True},
                                                       "renameByName": {"label": "Kamera", "bridge": "System", "Value #A": "Aktiv in HomeKit", "Value #B": "Ereignis-Fotos"}}}],
        overrides=[{"matcher": {"id": "byRegexp", "options": "Aktiv.*|Ereignis.*"}, "properties": [
            {"id": "mappings", "value": bool_map("ja", "nein", GREEN, ORANGE)}, {"id": "custom.cellOptions", "value": {"type": "color-text"}}]}])
    b.add(cam, 12, 8)
    b.add(series("Bewegungen pro Stunde", [t(f"sum(increases_over_time(({mot})[1h:30s]))", "alle Kameras")], "none",
                 draw="bars", fill=70, interval="1h", time_from="7d", overrides=[color_override("alle Kameras", ORANGE)]), 12, 8)

    b.row("Fenster & Türen (Homematic IP)")
    b.add(timeline("Fenster- und Türkontakte", [t(f'max by (room) ({HB}{{characteristic="ContactSensorState", service_type="ContactSensor", room!=""}})', "{{room}}")],
                   bool_map("offen", "zu", ORANGE, "#2b4b2b")), 16, 9)
    b.add(bargauge("Wie lange offen (letzte 24 h)", [
        t(f'sum_over_time((max by (room) ({HB}{{characteristic="ContactSensorState", service_type="ContactSensor", room!=""}}))[24h:1m]) / 60', "{{room}}", instant=True)],
        unit="suffix: h", min_=0, max_=24, decimals=1, thr=thresholds((GREEN, None), (ORANGE, 2), (RED, 8)), sort=False), 8, 9)
    b.add(timeline("Türschloss & Garagentor", [
        t(f'max({HB}{{characteristic="LockCurrentState"}})', "Türschloss Flur", "A"),
        t(f'max({HB}{{characteristic="CurrentDoorState"}})', "Garagentor", "B")],
        [], row_height=0.6), 24, 5)
    b.d["panels"][-1]["fieldConfig"]["overrides"] = [
        {"matcher": {"id": "byName", "options": "Türschloss Flur"}, "properties": [{"id": "mappings", "value": [{"type": "value", "options": {
            "0": {"text": "offen", "color": ORANGE}, "1": {"text": "verriegelt", "color": GREEN}, "2": {"text": "Störung", "color": RED}}}]}]},
        {"matcher": {"id": "byName", "options": "Garagentor"}, "properties": [{"id": "mappings", "value": [{"type": "value", "options": {
            "0": {"text": "offen", "color": ORANGE}, "1": {"text": "zu", "color": GREEN}, "2": {"text": "öffnet", "color": ORANGE}, "3": {"text": "schließt", "color": ORANGE}}}]}]}]

    b.row("Melder & Akkus")
    p = stat("Rauchmelder (X-Sense)", [t(f'max by (label) ({HB}{{characteristic=~"SmokeDetected|CarbonMonoxideDetected"}})', "{{label}}", instant=True)],
             thr=alarm_thr, mappings=bool_map("ALARM", "ok", RED, GREEN))
    p["options"]["textMode"] = "value_and_name"
    b.add(p, 12, 7)
    b.add(bargauge("Akku Sicherheitsgeräte", [t(f'max by (label) ({HB}{{characteristic="BatteryLevel", plugin=~".*(x-sense|blink|ezviz|homematicip|tuya).*"}})', "{{label}}", instant=True)],
                   thr=thresholds((RED, None), (ORANGE, 20), (GREEN, 40))), 12, 7)
    # Live-Bilder über go2rtc (EZVIZ, lokal per RTSP). Zugeklappt, damit nur bei Bedarf gestreamt wird.
    b.row("Live-Kameras (EZVIZ)", collapsed=True)
    live = []
    for cam, title in (("haustuer", "Haustür"), ("garage", "Garage"), ("garten", "Garten"), ("terrasse", "Terrasse"), ("wohnung", "Wohnung")):
        live.append(text(title, f'<iframe src="/go2rtc/stream.html?src={cam}&mode=mse" '
                                'style="border:0;width:100%;height:100%;background:#000" allow="autoplay; fullscreen"></iframe>', mode="html"))
    for i, p in enumerate(live):
        p["id"] = 900 + i
        p["datasource"] = DS
        p["options"]["code"] = {"showLineNumbers": False, "showMiniMap": False}
        p["gridPos"] = {"x": (i % 3) * 8, "y": b.y + (i // 3) * 10, "w": 8, "h": 10}
    b.d["panels"][-1]["panels"] = live
    return b


# ======================================================= 4. Raumklima & Wetter
def raumklima():
    b = Board("haus-raumklima", "Raumklima & Wetter", ["haus", "klima"], refresh="1m", time_from="now-48h")
    co2 = f'max by (label) ({HB}{{characteristic="CarbonDioxideLevel"}})'
    co2_thr = thresholds((GREEN, None), (YELLOW, 800), (ORANGE, 1000), (RED, 1400))
    p = stat("CO₂ jetzt (Netatmo)", [t(co2, "{{label}}", instant=True)], "ppm", 0, thr=co2_thr,
             desc="< 800 ppm gut · 800–1000 ok · > 1000 lüften · > 1400 schlecht")
    p["options"]["colorMode"] = "background_solid"
    p["options"]["textMode"] = "value_and_name"
    b.add(p, 8, 5)
    b.add(stat("Luftfeuchte innen", [t(f'max by (room) ({ROOM_H}{{room!="Außen"}})', "{{room}}", instant=True)], "humidity", 0,
               thr=thresholds((ORANGE, None), (GREEN, 40), (ORANGE, 60), (RED, 65)), text_mode="value_and_name"), 10, 5)
    b.add(stat("Fenster offen bei Heizung", [t(
        f'count(max by (room) ({HB}{{characteristic="ContactSensorState", service_type="ContactSensor", room!=""}}) == 1 '
        f'and on (room) max by (room) ({HB}{{characteristic="ValvePosition"}}) > 5) or vector(0)', instant=True)],
        decimals=0, thr=thresholds((GREEN, None), (ORANGE, 1)),
        desc="Räume mit offenem Fenster, in denen das Heizkörperventil gleichzeitig mehr als 5 % offen ist."), 6, 5)
    b.add(series("CO₂-Verlauf", [t(co2, "{{label}}")], "ppm", decimals=0, fill=0, thr=co2_thr, thr_style="line+area",
                 legend_calcs=["lastNotNull", "max", "mean"], legend="right"), 24, 9)
    b.add(series("Lüftungsbedarf: Stunden über 1000 ppm pro Tag", [
        t(f"sum_over_time(({co2} > bool 1000)[1d:10m]) / 6", "{{label}}", interval="1d")], "suffix: h", draw="bars", fill=70,
        decimals=1, time_from="14d"), 12, 8)
    b.add(timeline("Fenster offen vs. Heizventil", [
        t(f'max by (room) ({HB}{{characteristic="ContactSensorState", service_type="ContactSensor", room!=""}})', "Fenster {{room}}", "A"),
        t(f'max by (room) ({HB}{{characteristic="ValvePosition"}} > bool 5)', "Ventil {{room}}", "B")],
        [{"type": "value", "options": {"0": {"text": "zu", "color": "#2b2b2b"}, "1": {"text": "offen", "color": ORANGE}}}],
        desc="Offene Fenster bei offenem Heizventil fallen hier sofort auf.", row_height=0.7), 12, 8)

    b.row("Wetter (Netatmo-Außenmodul, Regen-/Windmesser, Wetterdienst)")
    WS = 'plugin="homebridge-ws"'
    b.add(stat("Außen jetzt", [t(f'max({ROOM_T}{{room="Außen"}})', instant=True)], "celsius", 1,
               thr=thresholds((PURPLE, None), (BLUE, 0), (GREEN, 10), (ORANGE, 25), (RED, 30))), 4, 4)
    b.add(stat("Gefühlt", [t(f'max({HB}{{characteristic="ApparentTemperature"}})', instant=True)], "celsius", 1, fixed(GREY)), 4, 4)
    b.add(stat("Wind", [t(f'max({HB}{{characteristic="WindSpeed"}})', instant=True)], "velocitykmh", 0, fixed(GREY)), 4, 4)
    b.add(stat("Regen 24 h", [t(f'max({HB}{{characteristic="Rain24h"}})', instant=True)], "lengthmm", 1, fixed(BLUE)), 4, 4)
    b.add(stat("UV-Index", [t(f'max({HB}{{characteristic="UvIndex"}})', instant=True)], decimals=0,
               thr=thresholds((GREEN, None), (YELLOW, 3), (ORANGE, 6), (RED, 8))), 4, 4)
    b.add(stat("Luftdruck", [t(f'max({HB}{{characteristic="AirPressure"}})', instant=True)], "pressurehpa", 0, fixed(GREY)), 4, 4)
    b.add(series("Temperatur außen", [
        t(f'max({ROOM_T}{{room="Außen"}})', "Netatmo Außenmodul", "A"),
        t(f'max({HB}{{characteristic="CurrentTemperature", {WS}, service_type="TemperatureSensor"}})', "Wetterdienst", "B"),
        t(f'max({HB}{{characteristic="DewPoint"}})', "Taupunkt", "C")], "celsius", decimals=1, fill=0,
        overrides=[color_override("Netatmo Außenmodul", ORANGE), color_override("Wetterdienst", GREY), color_override("Taupunkt", BLUE)]), 12, 8)
    b.add(series("Wind & Regen", [
        t(f'max({HB}{{characteristic="WindSpeed"}})', "Wind km/h", "A"),
        t(f'max({HB}{{characteristic="Rain1h"}})', "Regen 1 h (mm)", "B")], "none", fill=10,
        overrides=[color_override("Wind km/h", GREY), color_override("Regen 1 h (mm)", BLUE, {"custom.drawStyle": "bars", "custom.fillOpacity": 60})]), 12, 8)

    b.row("Markise")
    b.add(series("Markise (0 = eingefahren, 100 = ausgefahren)", [
        t(f'max({HB}{{characteristic="CurrentPosition"}})', "Markise")], "percent", min_=0, max_=100, fill=20,
        overrides=[color_override("Markise", YELLOW)]), 24, 6)
    return b


# ======================================================= 5. Geräte & Energie & System
def system():
    b = Board("haus-system", "Geräte & System", ["haus", "system"], refresh="30s", time_from="now-24h")
    b.add(stat("Homebridge", [t("max(homebridge_running) or max(homebridge_up)", instant=True)],
               mappings=bool_map("läuft", "keine Daten", GREEN, RED)), 4, 4)
    b.add(stat("Child-Bridges ok", [t("sum(homebridge_child_bridge_up)", "ok", "A", instant=True)], decimals=0, color=fixed(GREEN)), 4, 4)
    b.add(stat("Child-Bridges gestört", [t("count(homebridge_child_bridge_up == 0) or vector(0)", instant=True)], decimals=0,
               thr=thresholds((GREEN, None), (RED, 1))), 4, 4)
    b.add(stat("Akkus unter 20 %", [t(f'count(max by (label) ({HB}{{characteristic="BatteryLevel"}}) < 20) or vector(0)', instant=True)], decimals=0,
               thr=thresholds((GREEN, None), (ORANGE, 1))), 4, 4)
    b.add(stat("CPU-Temperatur Host", [t("homebridge_host_cpu_temperature_celsius", instant=True)], "celsius", 1,
               thr=thresholds((GREEN, None), (ORANGE, 65), (RED, 75))), 4, 4)
    b.add(stat("Laufzeit Host", [t("homebridge_host_uptime_seconds", instant=True)], "dtdurations", color=fixed(GREY)), 4, 4)

    b.row("Strommessung an Steckdosen (Tuya)")
    pw = f'max by (label) ({HB}{{characteristic="Consumption"}})'
    b.add(series("Leistung je Steckdose", [t(pw, "{{label}}")], "watt", fill=10, legend_calcs=["lastNotNull", "max", "mean"], legend="right"), 16, 9)
    b.add(bargauge("Jetzt", [t(f"{pw} > 0", "{{label}}", instant=True)], unit="watt", min_=0, max_=None,
                   thr=thresholds((BLUE, None)), decimals=0, sort=False), 8, 9)
    b.add(bargauge("Energie letzte 24 h (aus Leistung)", [t(f"integrate({pw}[24h]) / 3600000", "{{label}}", instant=True)],
                   unit="kwatth", min_=0, max_=None, thr=thresholds((BLUE, None)), decimals=2, sort=False), 12, 8)
    b.add(series("Anteil der Steckdosen am Hausverbrauch", [
        t(f"sum({pw})", "Steckdosen gemessen", "A"),
        t("sonnen_consumption_watts", "Haus gesamt", "B")], "watt", fill=15,
        overrides=[color_override("Haus gesamt", BLUE, {"custom.fillOpacity": 0}), color_override("Steckdosen gemessen", ORANGE)]), 12, 8)

    b.row("Pool, Garten, Sauna")
    b.add(timeline("An / aus", [
        t(f'max by (label) ({HB}{{characteristic="On", room=~"Pool|Sauna|Terrasse|Garage|Garten"}})', "{{label}}"),
    ], bool_map("an", "aus", BLUE, "#2b2b2b"), row_height=0.7), 24, 9)

    b.row("Saugroboter (Kobold)")
    b.add(bargauge("Akku", [t(f'max by (label) ({HB}{{characteristic="BatteryLevel", plugin="homebridge-kobold"}})', "{{label}}", instant=True)],
                   thr=thresholds((RED, None), (ORANGE, 20), (GREEN, 40)), sort=False), 8, 6)
    b.add(timeline("Status", [
        t(f'max by (label) ({HB}{{characteristic="OccupancyDetected", plugin="homebridge-kobold"}})', "{{label}}", "A"),
        t(f'max by (label) ({HB}{{characteristic="On", plugin="homebridge-kobold", label=~".* Sauge$"}})', "{{label}}", "B")],
        bool_map("ja", "nein", GREEN, "#2b2b2b"), row_height=0.7), 16, 6)

    b.row("Licht & Geräte")
    b.add(series("Eingeschaltete Lampen & Steckdosen", [
        t(f'count({HB}{{service_type="Lightbulb", characteristic="On"}} == 1) or vector(0)', "Lampen an", "A"),
        t(f'count({HB}{{service_type=~"Outlet|Switch", characteristic="On", plugin!="homebridge-kobold"}} == 1) or vector(0)', "Steckdosen/Schalter an", "B")],
        "none", fill=20, decimals=0,
        overrides=[color_override("Lampen an", YELLOW), color_override("Steckdosen/Schalter an", BLUE)]), 12, 8)
    b.add(bargauge("Lampen: Stunden an (letzte 24 h)", [
        t(f'sum_over_time((max by (label) ({HB}{{service_type="Lightbulb", characteristic="On"}}))[24h:1m]) / 60', "{{label}}", instant=True)],
        unit="suffix: h", min_=0, max_=24, thr=thresholds((YELLOW, None)), decimals=1, sort=False), 12, 8)

    b.row("Batterien aller Geräte")
    b.add(bargauge("Akkustand (niedrigste zuerst)", [t(f'max by (label) ({HB}{{characteristic="BatteryLevel"}})', "{{label}}", instant=True)],
                   thr=thresholds((RED, None), (ORANGE, 20), (GREEN, 40))), 16, 10)
    b.add(table("Batterie schwach gemeldet", [
        t(f'max by (label, bridge) ({HB}{{characteristic="StatusLowBattery"}}) == 1', "", instant=True)],
        transformations=[{"id": "organize", "options": {"excludeByName": {"Time": True, "Value": True},
                                                        "renameByName": {"label": "Gerät", "bridge": "Bridge"}}}]), 8, 10)

    b.row("Homebridge-Host & Bridges")
    b.add(timeline("Child-Bridges", [t("max by (bridge) (homebridge_child_bridge_up)", "{{bridge}}")],
                   bool_map("ok", "gestört", GREEN, RED), row_height=0.7), 24, 10)
    b.add(series("Host-Auslastung", [
        t("homebridge_host_cpu_load_percent", "CPU-Last %", "A"),
        t("100 * (1 - homebridge_host_memory_available_bytes / homebridge_host_memory_total_bytes)", "RAM belegt %", "B")],
        "percent", min_=0, max_=100, fill=10), 12, 7)
    b.add(series("CPU-Temperatur Host", [t("homebridge_host_cpu_temperature_celsius", "CPU")], "celsius", fill=10), 12, 7)
    b.row("Datenspeicher (USB-Stick)")
    b.add(stat("Frei auf dem Stick", [t("max(vm_free_disk_space_bytes)", instant=True)], "bytes", 1,
               thr=thresholds((RED, None), (ORANGE, 10e9), (GREEN, 20e9)),
               desc="Unter 5 GB nimmt VictoriaMetrics keine neuen Daten mehr an (Schutz vor vollem Stick)."), 6, 4)
    b.add(stat("Größe der Historie", [t("sum(vm_data_size_bytes)", instant=True)], "bytes", 1, fixed(BLUE)), 6, 4)
    b.add(stat("Zuwachs pro Tag", [t("sum(deriv(vm_data_size_bytes[1d])) * 86400", instant=True)], "bytes", 1, fixed(GREY),
               desc="Gemittelt über den letzten Tag."), 6, 4)
    b.add(stat("Reicht noch für", [t("(max(vm_free_disk_space_bytes) - 5e9) / clamp_min(sum(deriv(vm_data_size_bytes[1d])) * 86400, 1)", instant=True)],
               "d", 0, thr=thresholds((RED, None), (ORANGE, 365), (GREEN, 3650))), 6, 4)
    b.add(series("Größe der Historie & freier Platz", [
        t("sum(vm_data_size_bytes)", "Historie", "A"), t("max(vm_free_disk_space_bytes)", "frei", "B")], "bytes", fill=10,
        overrides=[color_override("Historie", BLUE), color_override("frei", GREEN, {"custom.axisPlacement": "right"})]), 24, 6)
    b.add(stat("sonnenBatterie-API", [t("sonnen_up", instant=True)], mappings=bool_map("ok", "Fehler", GREEN, RED)), 6, 4)
    b.add(stat("Homebridge-API", [t("homebridge_up", instant=True)], mappings=bool_map("ok", "Fehler", GREEN, RED)), 6, 4)
    b.add(stat("Letzte Homebridge-Abfrage vor", [t("homebridge_last_poll_age_seconds", instant=True)], "s", 0,
               thr=thresholds((GREEN, None), (ORANGE, 120), (RED, 600))), 6, 4)
    b.add(stat("HomeKit-Dienste", [t("homebridge_services_total", instant=True)], decimals=0, color=fixed(BLUE)), 6, 4)
    return b


# ======================================================= 7. Kosten & Ersparnis
def textvar(b, name, label, value, desc=""):
    b.d["templating"]["list"].append({"name": name, "label": label, "type": "textbox", "query": value,
                                      "current": {"text": value, "value": value}, "description": desc, "hide": 0})


def kosten():
    b = Board("haus-kosten", "Kosten & Ersparnis", ["haus", "energie"], refresh="1m", time_from="now/d")
    textvar(b, "strompreis", "Strompreis €/kWh", "0.32", "Arbeitspreis deines Stromtarifs (brutto)")
    textvar(b, "verguetung", "Einspeisevergütung €/kWh", "0.082", "EEG-Vergütung für eingespeisten Strom")
    textvar(b, "co2", "CO₂ kg/kWh (Strommix)", "0.38", "Emissionsfaktor des deutschen Strommix")
    imp, exp_, cons, prod = (kwh(m) for m in ("sonnen_grid_import_watts", "sonnen_grid_export_watts",
                                              "sonnen_consumption_watts", "sonnen_production_watts"))
    saved = f"(({cons}) - ({imp})) * $strompreis"
    revenue = f"({exp_}) * $verguetung"
    eur = thresholds(("text", None))
    for label_, tf in (("heute", "now/d"), ("diesen Monat", "now/M"), ("dieses Jahr", "now/y")):
        b.row(f"Bilanz {label_}")
        b.add(stat(f"Stromkosten {label_}", [t(f"({imp}) * $strompreis", instant=True)], "currencyEUR", 2, fixed(GREY), time_from=tf,
                   desc="Netzbezug × Strompreis (ohne Grundgebühr)."), 4, 4)
        b.add(stat(f"Einspeiseerlös {label_}", [t(revenue, instant=True)], "currencyEUR", 2, fixed("#6e9f2a"), time_from=tf), 4, 4)
        b.add(stat(f"Gespart durch PV & Akku {label_}", [t(saved, instant=True)], "currencyEUR", 2, fixed(YELLOW), time_from=tf,
                   desc="Selbst verbrauchter Solar-/Akkustrom, der nicht gekauft werden musste."), 4, 4)
        b.add(stat(f"Nutzen gesamt {label_}", [t(f"{saved} + {revenue}", instant=True)], "currencyEUR", 2, fixed(GREEN), time_from=tf,
                   desc="Ersparnis + Einspeiseerlös."), 4, 4)
        b.add(stat(f"Ohne PV hättest du gezahlt ({label_})", [t(f"({cons}) * $strompreis", instant=True)], "currencyEUR", 2, fixed(BLUE), time_from=tf), 4, 4)
        b.add(stat(f"CO₂ vermieden {label_}", [t(f"({prod}) * $co2", instant=True)], "masskg", 1, fixed("#56A64B"), time_from=tf), 4, 4)

    b.row("Verlauf pro Tag (letzte 30 Tage)")
    p = series("Euro pro Tag", [
        t(f"({kwh('sonnen_grid_import_watts', '1d')}) * $strompreis", "Stromkosten", "A", interval="1d"),
        t(f"(({kwh('sonnen_consumption_watts', '1d')}) - ({kwh('sonnen_grid_import_watts', '1d')})) * $strompreis", "Gespart", "B", interval="1d"),
        t(f"({kwh('sonnen_grid_export_watts', '1d')}) * $verguetung", "Einspeiseerlös", "C", interval="1d"),
    ], "currencyEUR", [color_override("Stromkosten", GREY), color_override("Gespart", YELLOW), color_override("Einspeiseerlös", "#6e9f2a")],
        draw="bars", fill=80, decimals=2, time_from="30d", legend_calcs=["sum", "mean"])
    p["fieldConfig"]["defaults"]["custom"]["barWidthFactor"] = 0.8
    b.add(p, 24, 9)
    b.add(series("Ersparnis kumuliert (letzte 30 Tage)", [
        t(f"(({kwh('sonnen_consumption_watts', '30d')}) - ({kwh('sonnen_grid_import_watts', '30d')})) * $strompreis + ({kwh('sonnen_grid_export_watts', '30d')}) * $verguetung",
          "Nutzen gleitend 30 Tage", "A", interval="1h")], "currencyEUR", [color_override("Nutzen gleitend 30 Tage", GREEN)],
        fill=20, decimals=2, time_from="30d", desc="Summe aus Ersparnis und Einspeiseerlös der jeweils letzten 30 Tage."), 24, 7)
    b.add(text("Hinweis", "Die Preise oben im Dashboard sind änderbar (Feld anklicken, Wert eintragen). "
               "Für dauerhafte Werte: Dashboard speichern oder in `tools/build_dashboards.py` anpassen. "
               "Grundgebühr und Wallbox-Tarife sind nicht berücksichtigt."), 24, 3)
    return b


# ======================================================= 8. Energie-Analyse
def analyse():
    b = Board("haus-analyse", "Energie-Analyse", ["haus", "energie"], refresh="1m", time_from="now/d")
    textvar(b, "strompreis", "Strompreis €/kWh", "0.32")
    surplus = "(sonnen_production_watts - sonnen_consumption_watts)"

    b.row("Jetzt")
    p = stat("Solarüberschuss jetzt", [t(f"clamp_min({surplus}, 0)", instant=True)], "watt", 0,
             thr=thresholds((GREY, None), (ORANGE, 300), (GREEN, 1500)),
             desc="Erzeugung minus Hausverbrauch. Ab ca. 1,5 kW lohnt es sich, Waschmaschine, Spülmaschine oder Wallbox zu starten.")
    b.add(p, 6, 5)
    p = stat("Empfehlung", [t(f"clamp_min({surplus}, 0)", instant=True)], thr=thresholds((GREY, None)), mappings=[
        {"type": "range", "options": {"from": 1500, "to": 1e9, "result": {"text": "Großverbraucher jetzt einschalten", "color": GREEN, "index": 0}}},
        {"type": "range", "options": {"from": 300, "to": 1500, "result": {"text": "Kleiner Überschuss", "color": ORANGE, "index": 1}}},
        {"type": "range", "options": {"from": 0, "to": 300, "result": {"text": "Kein Überschuss", "color": GREY, "index": 2}}}])
    b.add(p, 8, 5)
    b.add(stat("Grundlast (letzte 24 h)", [t("quantile_over_time(0.05, sonnen_consumption_watts[24h])", instant=True)], "watt", 0,
               thr=thresholds((GREEN, None), (ORANGE, 300), (RED, 500)),
               desc="Verbrauch, der praktisch nie unterschritten wird (5-%-Quantil): Router, Kühlschrank, Standby …"), 5, 5)
    b.add(stat("Grundlast kostet pro Jahr", [t("quantile_over_time(0.05, sonnen_consumption_watts[24h]) * 8.76 * $strompreis", instant=True)],
               "currencyEUR", 0, fixed(GREY), desc="Grundlast × 8760 h × Strompreis (ohne Abzug von Solarstrom)."), 5, 5)

    b.row("Heute im Vergleich")
    b.add(series("Hausverbrauch: heute, gestern, vor einer Woche", [
        t("sonnen_consumption_watts", "heute", "A"),
        t("sonnen_consumption_watts offset 1d", "gestern", "B"),
        t("sonnen_consumption_watts offset 7d", "vor 7 Tagen", "C")], "watt",
        [color_override("heute", BLUE), color_override("gestern", GREY, {"custom.lineStyle": {"fill": "dash", "dash": [6, 4]}}),
         color_override("vor 7 Tagen", PURPLE, {"custom.lineStyle": {"fill": "dot", "dash": [2, 4]}})],
        fill=10, time_from="now/d", interval="5m", legend_calcs=["mean", "max"]), 12, 8)
    b.add(series("Erzeugung: heute, gestern, vor einer Woche", [
        t("sonnen_production_watts", "heute", "A"),
        t("sonnen_production_watts offset 1d", "gestern", "B"),
        t("sonnen_production_watts offset 7d", "vor 7 Tagen", "C")], "watt",
        [color_override("heute", YELLOW), color_override("gestern", GREY, {"custom.lineStyle": {"fill": "dash", "dash": [6, 4]}}),
         color_override("vor 7 Tagen", ORANGE, {"custom.lineStyle": {"fill": "dot", "dash": [2, 4]}})],
        fill=10, time_from="now/d", interval="5m", legend_calcs=["mean", "max"]), 12, 8)

    b.row("Trends (letzte 30 Tage)")
    p = series("Grundlast & Überschussstunden pro Tag", [
        t("quantile_over_time(0.05, sonnen_consumption_watts[1d])", "Grundlast (W)", "A", interval="1d"),
        t(f"sum_over_time(({surplus} > bool 1000)[1d:1m]) / 60", "Stunden mit > 1 kW Überschuss", "B", interval="1d")],
        "watt", [color_override("Grundlast (W)", GREY),
                 color_override("Stunden mit > 1 kW Überschuss", GREEN, {"unit": "h", "custom.axisPlacement": "right", "custom.drawStyle": "bars", "custom.fillOpacity": 60})],
        fill=10, decimals=1, time_from="30d", legend_calcs=["mean"])
    b.add(p, 12, 8)
    p = series("Batterie: geladen / entladen pro Tag", [
        t(kwh("sonnen_battery_charge_watts", "1d"), "geladen", "A", interval="1d"),
        t(kwh("sonnen_battery_discharge_watts", "1d"), "entladen", "B", interval="1d"),
        t(f"({kwh('sonnen_battery_charge_watts', '1d')}) / (max(max_over_time(sonnen_full_charge_capacity_wh[1d])) / 1000)", "Vollzyklen", "C", interval="1d")],
        "kwatth", [color_override("geladen", GREEN), color_override("entladen", "#56A64B"),
                   color_override("Vollzyklen", PURPLE, {"unit": "none", "custom.axisPlacement": "right", "custom.drawStyle": "line"})],
        draw="bars", fill=70, decimals=2, time_from="30d", legend_calcs=["sum", "mean"])
    b.add(p, 12, 8)
    b.add(stat("Akku-Wirkungsgrad (7 Tage)", [t(f"({kwh('sonnen_battery_discharge_watts', '7d')}) / ({kwh('sonnen_battery_charge_watts', '7d')})", instant=True)],
               "percentunit", 0, thr=thresholds((RED, None), (ORANGE, 0.75), (GREEN, 0.85)),
               desc="Entladene ÷ geladene Energie. Typisch für Lithium-Eisenphosphat: 85–92 %."), 6, 4)
    b.add(stat("Überschuss ungenutzt eingespeist (7 Tage)", [t(kwh("sonnen_grid_export_watts", "7d"), instant=True)], "kwatth", 1, fixed("#6e9f2a"),
               desc="Diese Energie hätte man zeitversetzt selbst nutzen können (z. B. Wallbox, Warmwasser)."), 6, 4)
    b.add(stat("Netzbezug nachts (7 Tage)", [t(f"sum(integrate((sonnen_grid_import_watts and on() (hour() >= 22 or hour() < 6))[7d:1m])) / 3600000", instant=True)],
               "kwatth", 1, fixed(GREY), desc="Netzbezug zwischen 22 und 6 Uhr (UTC) – Hinweis, ob der Akku über Nacht reicht."), 6, 4)
    b.add(stat("Wallbox-Solaranteil (30 Tage)", [t(
        "sum(integrate((sum(sonnen_wallbox_watts) * clamp_max(sum(sonnen_production_watts) / clamp_min(sum(sonnen_consumption_watts), 1), 1))[30d:1m]))"
        " / clamp_min(sum(integrate(sum(sonnen_wallbox_watts)[30d:1m])), 1)",
        instant=True)], "percentunit", 0, thr=thresholds((ORANGE, None), (GREEN, 0.5)),
        desc="Grob geschätzter Anteil Solarstrom an der Wallbox-Ladung."), 6, 4)

    b.row("Heizung")
    valve = f'max by (room) ({HB}{{characteristic="ValvePosition"}})'
    b.add(bargauge("Heizstunden je Raum (letzte 24 h)", [t(f"sum_over_time(({valve} > bool 5)[24h:5m]) / 12", "{{room}}", instant=True)],
                   unit="suffix: h", min_=0, max_=24, thr=thresholds((BLUE, None), (ORANGE, 8), (RED, 16)), decimals=1, sort=False,
                   desc="Stunden mit Ventilöffnung über 5 %."), 10, 9)
    b.add(series("Heizbedarf vs. Außentemperatur (pro Tag)", [
        t(f"sum(sum_over_time(({valve} > bool 5)[1d:5m])) / 12", "Heizstunden (alle Räume)", "A", interval="1d"),
        t('avg_over_time(max(homebridge_room_temperature_celsius{room="Außen"})[1d:5m])', "Außen Ø °C", "B", interval="1d")],
        "h", [color_override("Heizstunden (alle Räume)", ORANGE, {"custom.drawStyle": "bars", "custom.fillOpacity": 60}),
              color_override("Außen Ø °C", BLUE, {"unit": "celsius", "custom.axisPlacement": "right"})],
        fill=10, decimals=1, time_from="30d"), 14, 9)

    b.row("Steckdosen: größte Verbraucher (7 Tage)")
    pw = f'max by (label) ({HB}{{characteristic="Consumption"}})'
    b.add(bargauge("kWh je Gerät (letzte 7 Tage)", [t(f"sort_desc(integrate({pw}[7d]) / 3600000)", "{{label}}", instant=True)],
                   unit="kwatth", min_=0, max_=None, thr=thresholds((BLUE, None)), decimals=1, sort=False), 12, 10)
    b.add(bargauge("Kosten je Gerät hochgerechnet aufs Jahr", [t(f"sort_desc(integrate({pw}[7d]) / 3600000 * 52 * $strompreis)", "{{label}}", instant=True)],
                   unit="currencyEUR", min_=0, max_=None, thr=thresholds((GREY, None)), decimals=0, sort=False,
                   desc="7-Tage-Verbrauch × 52 × Strompreis."), 12, 10)
    return b


# ======================================================= 9. Alles ok?
def status():
    b = Board("haus-status", "Alles ok?", ["haus"], refresh="30s", time_from="now-24h")
    ok_map = lambda ok, bad: [{"type": "value", "options": {"0": {"text": ok, "color": GREEN, "index": 0}}},
                              {"type": "range", "options": {"from": 1, "to": 1e9, "result": {"text": bad, "color": RED, "index": 1}}}]
    hint_map = lambda ok, bad: [{"type": "value", "options": {"0": {"text": ok, "color": GREEN, "index": 0}}},
                                {"type": "range", "options": {"from": 1, "to": 1e9, "result": {"text": bad, "color": ORANGE, "index": 1}}}]
    g = lambda e: f"(({e}) or vector(0))"
    critical = " + ".join(g(e) for e in (
        f'max({HB}{{characteristic=~"SmokeDetected|CarbonMonoxideDetected"}})',
        f'max({HB}{{characteristic="LeakDetected"}})',
        f'max({HB}{{characteristic="LockCurrentState"}}) == bool 2',
        f'max({HB}{{characteristic="ObstructionDetected"}})',
        'max(sonnen_status_flags_active) > bool 0'))
    hints = " + ".join(g(e) for e in (
        f'count({HB}{{characteristic="ContactSensorState", service_type="ContactSensor", room!=""}} == 1)',
        f'max({HB}{{characteristic="CurrentDoorState"}}) != bool 1',
        f'max({HB}{{characteristic="LockCurrentState"}}) == bool 0',
        'count(homebridge_child_bridge_up == 0)',
        f'count(max by (label) ({HB}{{characteristic="BatteryLevel"}}) < 20)',
        'max(sonnen_up) == bool 0', 'max(homebridge_up) == bool 0',
        'max(vm_free_disk_space_bytes) < bool 10e9'))

    b.row("Gesamt")
    p = stat("Kritisch", [t(critical, instant=True)], decimals=0, thr=thresholds((GREEN, None)), mappings=ok_map("Keine Alarme", "ALARM – Details unten"),
             desc="Rauch/CO, Wasser, Schloss-Störung, Garagentor blockiert, Fehlerbits der sonnenBatterie.")
    b.add(p, 12, 5)
    p = stat("Hinweise", [t(hints, instant=True)], decimals=0, thr=thresholds((GREEN, None)), mappings=[
        {"type": "value", "options": {"0": {"text": "Alles in Ordnung", "color": GREEN, "index": 0}}},
        {"type": "range", "options": {"from": 1, "to": 1e9, "result": {"text": "${__value.raw} Hinweis(e)", "color": ORANGE, "index": 1}}}],
        desc="Offene Fenster/Türen, Garage offen, Tür nicht verriegelt, gestörte Bridges, schwache Akkus, API-Ausfall, Speicher knapp.")
    b.add(p, 12, 5)

    b.row("Sicherheit")
    b.add(stat("Rauch / CO", [t(g(f'max({HB}{{characteristic=~"SmokeDetected|CarbonMonoxideDetected"}})'), instant=True)], mappings=ok_map("ruhig", "ALARM"), thr=thresholds((GREEN, None))), 4, 4)
    b.add(stat("Wasser", [t(g(f'max({HB}{{characteristic="LeakDetected"}})'), instant=True)], mappings=ok_map("trocken", "WASSER"), thr=thresholds((GREEN, None))), 4, 4)
    b.add(stat("Fenster/Türen offen", [t(g(f'count({HB}{{characteristic="ContactSensorState", service_type="ContactSensor", room!=""}} == 1)'), instant=True)],
               decimals=0, thr=thresholds((GREEN, None), (ORANGE, 1))), 4, 4)
    b.add(stat("Haustür", [t(f'max({HB}{{characteristic="LockCurrentState"}})', instant=True)], thr=thresholds((GREY, None)), mappings=[
        {"type": "value", "options": {"0": {"text": "offen", "color": ORANGE}, "1": {"text": "verriegelt", "color": GREEN},
                                      "2": {"text": "Störung", "color": RED}, "3": {"text": "unbekannt", "color": GREY}}}]), 4, 4)
    b.add(stat("Garagentor", [t(f'max({HB}{{characteristic="CurrentDoorState"}})', instant=True)], thr=thresholds((GREY, None)), mappings=[
        {"type": "value", "options": {"0": {"text": "offen", "color": ORANGE}, "1": {"text": "zu", "color": GREEN}, "2": {"text": "öffnet", "color": ORANGE},
                                      "3": {"text": "schließt", "color": ORANGE}, "4": {"text": "blockiert", "color": RED}}}]), 4, 4)
    p = stat("Alarmanlage", [t(f'max by (bridge) ({HB}{{characteristic="SecuritySystemCurrentState"}})', "{{bridge}}", instant=True)], thr=thresholds((GREY, None)), mappings=[
        {"type": "value", "options": {"0": {"text": "Zuhause", "color": BLUE}, "1": {"text": "scharf", "color": GREEN}, "2": {"text": "Nacht", "color": PURPLE},
                                      "3": {"text": "unscharf", "color": GREY}, "4": {"text": "AUSGELÖST", "color": RED}}}])
    b.add(p, 4, 4)

    b.row("Energie & Technik")
    b.add(stat("Akku", [t("sonnen_soc_percent", instant=True)], "percent", 0, thr=thresholds((RED, None), (ORANGE, 15), (GREEN, 40))), 4, 4)
    b.add(stat("Stromnetz", [t("sonnen_on_grid", instant=True)], mappings=bool_map("verbunden", "NOTSTROM", GREEN, RED), thr=thresholds((GREY, None))), 4, 4)
    b.add(stat("sonnenBatterie", [t(g("max(sonnen_status_flags_active)"), instant=True)], mappings=ok_map("ok", "Fehlerbit aktiv"), thr=thresholds((GREEN, None))), 4, 4)
    b.add(stat("Homebridge", [t("min(homebridge_up) * min(homebridge_running)", instant=True)], mappings=bool_map("läuft", "STÖRUNG", GREEN, RED), thr=thresholds((GREY, None))), 4, 4)
    b.add(stat("Gestörte Bridges", [t(g("count(homebridge_child_bridge_up == 0)"), instant=True)], decimals=0, thr=thresholds((GREEN, None), (RED, 1))), 4, 4)
    b.add(stat("Speicher Stick frei", [t("max(vm_free_disk_space_bytes)", instant=True)], "bytes", 0, thr=thresholds((RED, None), (ORANGE, 10e9), (GREEN, 20e9))), 4, 4)

    b.row("Klima")
    b.add(stat("Fenster offen + Heizung an", [t(g(f'count(max by (room) ({HB}{{characteristic="ContactSensorState", service_type="ContactSensor", room!=""}}) == 1 and on (room) max by (room) ({HB}{{characteristic="ValvePosition"}}) > 5)'), instant=True)],
               decimals=0, thr=thresholds((GREEN, None), (ORANGE, 1))), 6, 4)
    b.add(stat("CO₂ höchster Raum", [t(f'max({HB}{{characteristic="CarbonDioxideLevel"}})', instant=True)], "ppm", 0,
               thr=thresholds((GREEN, None), (ORANGE, 1000), (RED, 1400)), desc="Ab 1000 ppm lüften."), 6, 4)
    b.add(stat("Räume über 65 % Luftfeuchte", [t(g("count(homebridge_room_humidity_percent{room!=\"Außen\"} > 65)"), instant=True)],
               decimals=0, thr=thresholds((GREEN, None), (ORANGE, 1)), desc="Dauerhaft über 65 % steigt das Schimmelrisiko."), 6, 4)
    b.add(stat("Kältester Raum", [t('min(homebridge_room_temperature_celsius{room!="Außen"})', instant=True)], "celsius", 1,
               thr=thresholds((BLUE, None), (GREEN, 18), (ORANGE, 26))), 6, 4)

    b.row("Was ist gerade offen, an oder schwach?")
    org = lambda ren: [{"id": "organize", "options": {"excludeByName": {"Time": True, "Value": True}, "renameByName": ren}}]
    b.add(table("Offene Fenster & Türen", [t(f'max by (label, room) ({HB}{{characteristic="ContactSensorState", service_type="ContactSensor"}}) == 1', instant=True)],
                transformations=org({"label": "Kontakt", "room": "Raum"})), 8, 9)
    b.add(table("Eingeschaltete Lampen", [t(f'max by (label, room) ({HB}{{service_type="Lightbulb", characteristic="On"}}) == 1', instant=True)],
                transformations=org({"label": "Lampe", "room": "Raum"})), 8, 9)
    b.add(table("Akkus unter 20 %", [t(f'max by (label) ({HB}{{characteristic="BatteryLevel"}}) < 20', instant=True)],
                transformations=[{"id": "organize", "options": {"excludeByName": {"Time": True}, "renameByName": {"label": "Gerät", "Value": "Akku %"}}}]), 8, 9)
    return b


# ======================================================= 6. Wand-Tablet
def tablet(boards):
    """Kompakte Übersicht für ein Wand-Tablet: Panels werden aus den anderen Dashboards übernommen."""
    import copy

    def take(board, title):
        for p in board.d["panels"]:
            if p.get("title") == title:
                return copy.deepcopy(p)
        raise KeyError(title)

    sol, tmp, sec, klima, sysb = boards
    b = Board("haus-tablet", "Wand-Tablet", ["haus"], refresh="30s", time_from="now/d")
    b.d["links"] = []
    flow = take(sol, "Energiefluss live")
    f = 0.78  # Canvas arbeitet mit festen Pixeln: für die schmalere Tablet-Spalte verkleinern
    for el in flow["options"]["root"]["elements"]:
        for k in ("top", "left", "width", "height"):
            el["placement"][k] = round(el["placement"][k] * f)
        if "size" in el.get("config", {}):
            el["config"]["size"] = round(el["config"]["size"] * f)
        if "radius" in el.get("border", {}):
            el["border"]["radius"] = round(el["border"]["radius"] * f)
    b.place(flow, 0, 0, 10, 13)
    b.place(take(sol, "Ladestand Batterie"), 10, 0, 4, 6)
    b.place(take(sol, "PV heute"), 14, 0, 5, 3)
    b.place(take(sol, "Verbrauch heute"), 19, 0, 5, 3)
    b.place(take(sol, "Autarkie heute"), 14, 3, 5, 3)
    b.place(take(sol, "Bezug heute"), 19, 3, 5, 3)
    rt = take(tmp, "Jetzt")
    rt["title"] = "Raumtemperaturen"
    rt["targets"][0]["expr"] = rt["targets"][0]["expr"].replace('{room=~"$raum"}', "")
    b.place(rt, 10, 6, 14, 7)
    x = 0
    for title in ("Rauchmelder (9 + CO)", "Hochwassersensor", "Fenster/Türen offen", "Türschloss Flur", "Garagentor", "Bewegung jetzt"):
        b.place(take(sec, title), x, 13, 4, 4)
        x += 4
    al = take(sec, "Alarmsysteme")
    b.place(al, 0, 17, 12, 5)
    co2 = take(klima, "CO₂ jetzt (Netatmo)")
    b.place(co2, 12, 17, 6, 5)
    b.place(take(klima, "Außen jetzt"), 18, 17, 3, 5)
    b.place(take(sysb, "Akkus unter 20 %"), 21, 17, 3, 5)
    return b


if __name__ == "__main__":
    boards = (solar(), temperaturen(), sicherheit(), raumklima(), system())
    for board, f in zip(boards, ("01-solar.json", "02-temperaturen.json", "03-sicherheit.json", "04-raumklima.json", "05-system.json")):
        board.save(f)
    tablet(boards).save("06-tablet.json")
    kosten().save("07-kosten.json")
    analyse().save("08-analyse.json")
    status().save("09-status.json")
