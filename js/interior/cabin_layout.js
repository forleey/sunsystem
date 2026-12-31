// Metres, +Y up and -Z forward. Each entry gives x, z and quarter turns about Y.
// Room coordinates start at the door sill. The deck and Blender read this same plan.
export const CABIN = {
  "revision": "sweep-1",
  "floor": -1.16,
  "rooms": {
    "cockpit": {"tag": "Bridge", "label": "Brücke", "code": "01", "entry": [0, -7.8, 0], "width": 7.8, "depth": 4.85, "height": 3.27, "light": "#7afbe4", "view": [[1.16, -0.85], [-0.32, 1.4, -3.4]]},
    "corridor": {"tag": "Passage", "label": "Mittelgang", "code": "00", "entry": [0, 0, 0], "width": 2.88, "depth": 15.6, "height": 2.86, "light": "#b4e7dc", "view": [[0.16, -6.68], [-0.11, 1.39, 1.55]]},
    "sleeping": {"tag": "Quarters", "label": "Schlafquartier", "code": "02", "entry": [-1.44, -5.85, 1], "width": 3.9, "depth": 3.86, "height": 2.86, "light": "#f5b16a", "view": [[0.42, -0.51], [-0.42, 1.25, -2.62]]},
    "galley": {"tag": "Galley", "label": "Kombüse & Messe", "code": "03", "entry": [1.44, -5.85, -1], "width": 3.9, "depth": 3.86, "height": 2.86, "light": "#ffbf72", "view": [[-0.44, -0.55], [0.16, 1.16, -2.6]]},
    "wash": {"tag": "Washroom", "label": "Bad & WC", "code": "04", "entry": [-1.44, -1.95, 1], "width": 3.9, "depth": 3.86, "height": 2.86, "light": "#91dbe6", "view": [[0.39, -0.51], [-0.23, 1.13, -2.52]]},
    "medical": {"tag": "Med bay", "label": "Krankenstation", "code": "05", "entry": [1.44, -1.95, -1], "width": 3.9, "depth": 3.86, "height": 2.86, "light": "#8fdfef", "view": [[0.41, -0.54], [-0.28, 1.24, -2.62]]},
    "life": {"tag": "Life support", "label": "Lebenserhaltung", "code": "06", "entry": [-1.44, 1.95, 1], "width": 3.9, "depth": 3.86, "height": 2.86, "light": "#9af198", "view": [[-0.35, -0.5], [0.32, 1.31, -2.73]]},
    "workshop": {"tag": "Armoury", "label": "Werkstatt & Waffenlager", "code": "07", "entry": [1.44, 1.95, -1], "width": 3.9, "depth": 3.86, "height": 2.86, "light": "#ff965c", "view": [[-0.35, -0.5], [0.32, 1.17, -2.81]]},
    "cargo": {"tag": "Cargo", "label": "Frachtraum", "code": "08", "entry": [-1.44, 5.85, 1], "width": 3.9, "depth": 3.86, "height": 2.86, "light": "#ffc258", "view": [[0.4, -0.56], [-0.24, 1.14, -2.55]]},
    "airlock": {"tag": "Airlock", "label": "Luftschleuse", "code": "09", "entry": [1.44, 5.85, -1], "width": 3.9, "depth": 3.86, "height": 2.86, "light": "#f79355", "view": [[0.12, -0.51], [-0.12, 1.34, -3.54]]},
    "engineering": {"tag": "Engineering", "label": "Maschinenraum", "code": "10", "entry": [0, 7.8, 2], "width": 7.9, "depth": 4.4, "height": 3.33, "light": "#5eebca", "view": [[0.38, -0.43], [-0.40, 1.42, -2.98]]}
  },
  "door": {"width": 1.42, "height": 2.19, "depth": 0.186, "travel": 0.748, "seconds": 0.57, "delay": 1.18},
  "windows": [
    {"room": "cockpit", "name": "port", "edge": [[-3.9, 0], [-3.9, -2.7]], "height": 1.73, "sill": 1.05, "margin": 0.16, "clip": 0.28},
    {"room": "cockpit", "name": "navigation", "edge": [[-3.9, -2.7], [-1.86, -4.85]], "height": 1.73, "sill": 1.05, "margin": 0.16, "clip": 0.28},
    {"room": "cockpit", "name": "forward", "edge": [[-1.86, -4.85], [1.86, -4.85]], "height": 1.73, "sill": 1.05, "margin": 0.16, "clip": 0.28},
    {"room": "cockpit", "name": "helm", "edge": [[1.86, -4.85], [3.9, -2.7]], "height": 1.73, "sill": 1.05, "margin": 0.16, "clip": 0.28},
    {"room": "cockpit", "name": "starboard", "edge": [[3.9, -2.7], [3.9, 0]], "height": 1.73, "sill": 1.05, "margin": 0.16, "clip": 0.28},
    {"room": "sleeping", "name": "sleeping", "edge": [[-1.95, -3.86], [1.95, -3.86]], "height": 1.02, "sill": 1.13, "margin": 0.79, "clip": 0.38},
    {"room": "galley", "name": "galley", "edge": [[-1.95, -3.86], [1.95, -3.86]], "height": 1.02, "sill": 1.13, "margin": 0.79, "clip": 0.38}
  ],
  "pilot": {"eye": [0, 1.3, -3.01], "stand": [0.91, -2.55]},
  "seating": {
    "desk": {"room":"sleeping", "eye":[0.77,1.382,-2.544], "stand":[0,-2.29], "lookAt":[1.56,1.241,-2.571], "range":1.17},
    "mess": {"room":"galley", "eye":[1.235,1.352,-2.262], "stand":[0.36,-1.414], "lookAt":[-0.82,1.016,-2.784], "range":1.53}
  },
  "core": [0, 1.57, -2.73],
  "views": {
    "cockpit_wide": ["cockpit", [-0.81, -0.83], [0.25, 1.46, -4.03]],
    "doors": ["corridor", [0.33, -3.71], [-1.44, 1.3, -5.85]],
    "door_control": ["corridor", [-0.15, -5.85], [-1.44, 1.42, -5.85]]
  }
};
