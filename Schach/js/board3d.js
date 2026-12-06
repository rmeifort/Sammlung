/*
 * 3D-Schachbrett-Ansicht (Three.js, lokal in libs/three.min.js).
 * - Gedrechselte Figuren (LatheGeometry), Springer-Kopf als Extrusion
 * - Holz Brett mit Rahmen, weiche Schatten
 * - Eigene Orbit-Steuerung: Ziehen = drehen, Rad/Pinch = zoomen
 * - Klick (ohne Zug) = Feld anklicken; Zug-Animationen; Highlights
 */
(function () {
  'use strict';
  var E = window.ChessEngine;

  var LIGHT_SQ = 0xe9c99b;
  var DARK_SQ = 0x96613a;
  var FRAME_WOOD = 0x4a3222;
  var PLATE_WOOD = 0x2e2015;
  var WHITE_PIECE = 0xf7f1e3;

  var HOME_THETA = 0, HOME_PHI = 0.80, HOME_RADIUS = 14.5;

  function squarePos(sq) {
    return { x: E.fileOf(sq) - 3.5, z: 3.5 - E.rankOf(sq) };
  }

  function lathe(pts) {
    return new THREE.LatheGeometry(pts.map(function (p) {
      return new THREE.Vector2(p[0], p[1]);
    }), 40);
  }

  // Profile (Radius, Hoehe) – ein Feld = 1 Einheit
  var PROFILES = {
    p: [[0, 0], [0.27, 0], [0.27, 0.04], [0.23, 0.075], [0.165, 0.105], [0.13, 0.16],
        [0.11, 0.30], [0.10, 0.42], [0.145, 0.47], [0.15, 0.51], [0.10, 0.55], [0.095, 0.585],
        [0.15, 0.65], [0.165, 0.72], [0.15, 0.80], [0.095, 0.865], [0.045, 0.895], [0, 0.905]],
    r: [[0, 0], [0.29, 0], [0.29, 0.04], [0.245, 0.08], [0.185, 0.115], [0.165, 0.18],
        [0.16, 0.52], [0.185, 0.60], [0.23, 0.64], [0.24, 0.70], [0.24, 0.84],
        [0.275, 0.86], [0.275, 0.98], [0.195, 0.98], [0.195, 0.90], [0, 0.90]],
    b: [[0, 0], [0.27, 0], [0.27, 0.04], [0.23, 0.075], [0.165, 0.105], [0.13, 0.16],
        [0.11, 0.32], [0.10, 0.46], [0.15, 0.51], [0.155, 0.55], [0.105, 0.59], [0.10, 0.62],
        [0.145, 0.70], [0.155, 0.78], [0.125, 0.88], [0.07, 0.955], [0.085, 1.00],
        [0.075, 1.045], [0.04, 1.07], [0, 1.075]],
    q: [[0, 0], [0.29, 0], [0.29, 0.04], [0.245, 0.08], [0.18, 0.115], [0.145, 0.18],
        [0.115, 0.42], [0.10, 0.60], [0.15, 0.66], [0.155, 0.70], [0.105, 0.74], [0.10, 0.78],
        [0.16, 0.86], [0.205, 0.96], [0.22, 1.06], [0.20, 1.10], [0.145, 1.08], [0.125, 1.00], [0, 0.98]],
    k: [[0, 0], [0.29, 0], [0.29, 0.04], [0.245, 0.08], [0.18, 0.115], [0.145, 0.18],
        [0.115, 0.44], [0.10, 0.62], [0.155, 0.68], [0.16, 0.72], [0.105, 0.76], [0.10, 0.80],
        [0.155, 0.88], [0.19, 0.97], [0.20, 1.05], [0.18, 1.09], [0.13, 1.07], [0.11, 1.00], [0, 0.98]],
    n: [[0, 0], [0.28, 0], [0.28, 0.04], [0.235, 0.08], [0.175, 0.115], [0.15, 0.17],
        [0.14, 0.24], [0, 0.245]]
  };

  // Springer-Kopf als 3D-Skulptur aus uebereinandergreifenden Kapseln
  // (Hals, Kopf, Schnauze) + Ohren (Kegel) + Augen (Kugeln).
  // Kapseln statt Extrusion: liest sich aus jedem Kamerawinkel als
  // Pferd — eine flache Silhouette kollabiert von hinten zu einer "Flosse".
  // Lokaler Raum: Schnauze zeigt in +x, oben ist +y.
  function capsulePart(x1, y1, x2, y2, radius) {
    var dx = x2 - x1, dy = y2 - y1;
    var dist = Math.sqrt(dx * dx + dy * dy);
    return {
      geom: new THREE.CapsuleGeometry(radius, dist, 6, 14),
      x: (x1 + x2) / 2, y: (y1 + y2) / 2, z: 0,
      rz: Math.atan2(-dx, dy) // +y-Achse auf Richtung (dx,dy) drehen
    };
  }

  function taperPart(x1, y1, x2, y2, r1, r2) {
    var dx = x2 - x1, dy = y2 - y1;
    var dist = Math.sqrt(dx * dx + dy * dy);
    return {
      geom: new THREE.CylinderGeometry(r2, r1, dist, 12), // duenn am Ende (x2,y2)
      x: (x1 + x2) / 2, y: (y1 + y2) / 2, z: 0,
      rz: Math.atan2(-dx, dy)
    };
  }

  function knightParts() {
    function hp(part) { part.head = true; return part; }
    return [
      // Nacken + Maehne bleiben am Koerper (drehen nicht mit dem Kopf mit)
      capsulePart(-0.04, 0.14, 0.10, 0.68, 0.095),   // schlanker Nacken
      capsulePart(-0.115, 0.28, -0.015, 0.78, 0.055), // Maehnekamm am Nacken
      // Kopfbau — rotiert als Ganzes um die Figurenachse (head: true),
      // damit das Pferdprofil auch von hinten lesbar bleibt:
      hp(capsulePart(0.10, 0.88, 0.36, 0.64, 0.15)),             // grosser Schaedel
      hp(taperPart(0.30, 0.68, 0.58, 0.47, 0.11, 0.048)),        // lange konische Schnauze
      hp({ geom: new THREE.SphereGeometry(0.048, 12, 10), x: 0.58, y: 0.47, z: 0 }), // Nasenkuppe
      hp({ geom: new THREE.ConeGeometry(0.05, 0.20, 12), x: 0.14, y: 1.04, z: 0.06, rz: 0.5 }),
      hp({ geom: new THREE.ConeGeometry(0.05, 0.20, 12), x: 0.14, y: 1.04, z: -0.06, rz: 0.5 }),
      hp({ geom: new THREE.SphereGeometry(0.028, 12, 10), x: 0.30, y: 0.86, z: 0.125, matKey: 'eye' }),
      hp({ geom: new THREE.SphereGeometry(0.028, 12, 10), x: 0.30, y: 0.86, z: -0.125, matKey: 'eye' })
    ];
  }

  function buildGeometries() {
    var geoms = {};
    ['p', 'r', 'b', 'q', 'k', 'n'].forEach(function (t) {
      geoms[t] = { body: lathe(PROFILES[t]), extras: [] };
    });
    var i, a;
    // Turm: Zinnen
    for (i = 0; i < 6; i++) {
      a = i * Math.PI / 3;
      geoms.r.extras.push({
        geom: new THREE.BoxGeometry(0.09, 0.11, 0.12),
        x: Math.cos(a) * 0.235, y: 1.035, z: Math.sin(a) * 0.235, ry: -a
      });
    }
    // Dame: Krone aus Kugeln + Pearl
    for (i = 0; i < 8; i++) {
      a = i * Math.PI / 4;
      geoms.q.extras.push({
        geom: new THREE.SphereGeometry(0.045, 16, 12),
        x: Math.cos(a) * 0.185, y: 1.12, z: Math.sin(a) * 0.185
      });
    }
    geoms.q.extras.push({ geom: new THREE.SphereGeometry(0.06, 16, 12), x: 0, y: 1.10, z: 0 });
    // König: Kreuz
    geoms.k.extras.push({ geom: new THREE.BoxGeometry(0.06, 0.34, 0.06), x: 0, y: 1.19, z: 0 });
    geoms.k.extras.push({ geom: new THREE.BoxGeometry(0.20, 0.06, 0.06), x: 0, y: 1.26, z: 0 });
    // Springer: 3D-Kopf aus Kapseln + Ohren + Augen (eigene 3D-Teile,
    // aus jedem Winkel lesbar)
    geoms.n.extras = geoms.n.extras.concat(knightParts());
    return geoms;
  }

  function Board3D(container, onSquare) {
    this.container = container;
    this.onSquare = onSquare;
    this.boardGen = 0;
    this.pieceMeshes = new Map();

    // Kamerazustand (Kugelkoordinaten um Brettmitte)
    // Grundstellung: Brett waagerecht von vorn, leicht erhöhter Blickwinkel
    this.theta = HOME_THETA; this.phi = HOME_PHI; this.radius = HOME_RADIUS;
    this.tTheta = HOME_THETA; this.tPhi = HOME_PHI; this.tRadius = HOME_RADIUS;
    this.flipped = false;

    this._initScene();
    this._initLights();
    this._initBoard();
    this._initOverlays();

    this.geoms = buildGeometries();
    this.matWhite = new THREE.MeshStandardMaterial({
      color: WHITE_PIECE, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide
    });
    this.matBlack = new THREE.MeshStandardMaterial({
      color: 0x35261c, roughness: 0.4, metalness: 0.08, side: THREE.DoubleSide
    });
    this.matEyeW = new THREE.MeshStandardMaterial({ color: 0x241a10, roughness: 0.3 });
    this.matEyeB = new THREE.MeshStandardMaterial({ color: 0x9a8468, roughness: 0.45 });
    this.pieceGroup = new THREE.Group();
    this.scene.add(this.pieceGroup);
    this._raycaster = new THREE.Raycaster();

    this._active = true;   // nur sichtbar zeichnen
    this._raf = 0;         // laufender Frame-Request
    this._anims = 0;       // laufende Figuren-Animationen
    this._needsRender = true;

    this._initInput();
    this.resize();
    this.invalidate();
  }

  Board3D.prototype._initScene = function () {
    var self = this;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    window.addEventListener('resize', function () { self.resize(); });
    // Nach dem Laden der Schatten/Materialien einmal neu zeichnen
    this.renderer.domElement.addEventListener('webglcontextrestored', function () { self.invalidate(); });
    if (window.ResizeObserver) {
      new ResizeObserver(function () { self.resize(); }).observe(this.container);
    }
  };

  Board3D.prototype._initLights = function () {
    this.scene.add(new THREE.HemisphereLight(0xfff2e0, 0x30363e, 0.9));

    var key = new THREE.DirectionalLight(0xfff1de, 2.6);
    key.position.set(7, 13, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -9;
    key.shadow.camera.right = 9;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -9;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 40;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    var fill = new THREE.DirectionalLight(0xbfd4ff, 1.0);
    fill.position.set(-8, 7, -7);
    this.scene.add(fill);
  };

  Board3D.prototype._initBoard = function () {
    var g = new THREE.Group();
    this.scene.add(g);
    this.boardGroup = g;

    var frameMat = new THREE.MeshStandardMaterial({ color: FRAME_WOOD, roughness: 0.5, metalness: 0.08 });
    var frame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.5, 9.6), frameMat);
    frame.position.y = -0.14; // Oberkante leicht unter den Feldern (0.12)
    frame.receiveShadow = true;
    frame.castShadow = true;
    g.add(frame);

    var plateMat = new THREE.MeshStandardMaterial({ color: PLATE_WOOD, roughness: 0.6 });
    var plate = new THREE.Mesh(new THREE.BoxGeometry(10.3, 0.16, 10.3), plateMat);
    plate.position.y = -0.46;
    plate.receiveShadow = true;
    plate.castShadow = true;
    g.add(plate);

    this.squareMeshes = [];
    var lightMat = new THREE.MeshStandardMaterial({ color: LIGHT_SQ, roughness: 0.42, metalness: 0.02 });
    var darkMat = new THREE.MeshStandardMaterial({ color: DARK_SQ, roughness: 0.42, metalness: 0.02 });
    var sqGeo = new THREE.BoxGeometry(0.99, 0.12, 0.99);
    for (var sq = 0; sq < 64; sq++) {
      var f = E.fileOf(sq), r = E.rankOf(sq);
      var isLight = (f + r) % 2 === 1;
      var mat = (isLight ? lightMat : darkMat).clone();
      var jitter = ((sq * 2654435761) % 1000) / 1000 - 0.5;
      mat.color.offsetHSL(0, 0, jitter * 0.03);
      var m = new THREE.Mesh(sqGeo, mat);
      var pos = squarePos(sq);
      m.position.set(pos.x, 0.06, pos.z);
      m.receiveShadow = true;
      m.userData.sq = sq;
      g.add(m);
      this.squareMeshes.push(m);
    }

    // Schattenfang fuer den Boden
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.ShadowMaterial({ opacity: 0.3 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.545;
    ground.receiveShadow = true;
    this.scene.add(ground);
  };

  Board3D.prototype._initOverlays = function () {
    this.overlayGroup = new THREE.Group();
    this.scene.add(this.overlayGroup);

    function flat(geo, color, opacity) {
      var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: color, transparent: true, opacity: opacity, depthWrite: false
      }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 5;
      return m;
    }

    var plane = new THREE.PlaneGeometry(0.94, 0.94);
    this.selOverlay = flat(plane, 0xffd75e, 0.55);
    this.lastFromOverlay = flat(plane.clone(), 0xbcc94a, 0.42);
    this.lastToOverlay = flat(plane.clone(), 0xbcc94a, 0.42);
    this.checkOverlay = flat(plane.clone(), 0xe53935, 0.6);
    this.overlayGroup.add(this.selOverlay, this.lastFromOverlay, this.lastToOverlay, this.checkOverlay);

    this.dotPool = [];
    this.ringPool = [];
    var dotGeo = new THREE.CircleGeometry(0.13, 24);
    var ringGeo = new THREE.RingGeometry(0.34, 0.45, 32);
    var i;
    for (i = 0; i < 32; i++) {
      var d = flat(dotGeo, 0x1e5b2a, 0.85);
      this.dotPool.push(d);
      this.overlayGroup.add(d);
    }
    for (i = 0; i < 10; i++) {
      var rg = flat(ringGeo, 0xd2452f, 0.9);
      this.ringPool.push(rg);
      this.overlayGroup.add(rg);
    }
  };

  Board3D.prototype._makePiece = function (type, color, sq) {
    var mat = color === 'w' ? this.matWhite : this.matBlack;
    var group = new THREE.Group();

    var body = new THREE.Mesh(this.geoms[type].body, mat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Springer: der Kopfbau (head:true) rotiert zusaetzlich um die
    // Figurenachse, damit das Pferdprofil auch von hinten lesbar bleibt
    var headGroup = null;
    if (type === 'n') {
      headGroup = new THREE.Group();
      var f = E.fileOf(sq);
      var tilt = (f < 4 ? 0.18 : -0.18) * (color === 'w' ? 1 : -1);
      group.rotation.y = (color === 'w' ? Math.PI / 2 : -Math.PI / 2) + tilt;
      headGroup.rotation.y = tilt * 2.5; // Kopf starker nach aussen als der Koerper
      group.add(headGroup);
    }

    var extras = this.geoms[type].extras;
    for (var i = 0; i < extras.length; i++) {
      var ex = extras[i];
      var exMat = ex.matKey === 'eye'
        ? (color === 'w' ? this.matEyeW : this.matEyeB)
        : mat;
      var m = new THREE.Mesh(ex.geom, exMat);
      m.position.set(ex.x || 0, ex.y || 0, ex.z || 0);
      if (ex.ry) m.rotation.y = ex.ry;
      if (ex.rz) m.rotation.z = ex.rz;
      m.castShadow = true;
      if (ex.head && headGroup) headGroup.add(m);
      else group.add(m);
    }

    var pos = squarePos(sq);
    group.position.set(pos.x, 0.12, pos.z);
    group.userData.sq = sq;
    return group;
  };

  // Vollstaendige Synchronisation (Neustart, Ruegaengig, Ansichtswechsel)
  Board3D.prototype.setBoard = function (state) {
    this.invalidate();
    this.boardGen++;
    while (this.pieceGroup.children.length) this.pieceGroup.remove(this.pieceGroup.children[0]);
    this.pieceMeshes = new Map();
    var board = state.board;
    for (var sq = 0; sq < 64; sq++) {
      var p = board[sq];
      if (!p) continue;
      var g = this._makePiece(E.typeOf(p), E.colorOf(p), sq);
      this.pieceGroup.add(g);
      this.pieceMeshes.set(sq, g);
    }
  };

  Board3D.prototype.playMove = function (rec) {
    var self = this;
    var gen = this.boardGen;
    var mover = this.pieceMeshes.get(rec.from);
    if (!mover) return; // Brobbresync hinkt hinterher – passiert nicht

    var capSq = rec.ep ? (rec.to + (rec.color === 'w' ? 8 : -8)) : rec.to;
    var capG = this.pieceMeshes.get(capSq);
    if (capG && capSq !== rec.from) {
      this.pieceMeshes.delete(capSq);
      this._fadeOut(capG, gen);
    }
    this.pieceMeshes.delete(rec.from);
    this.pieceMeshes.set(rec.to, mover);
    mover.userData.sq = rec.to;

    if (rec.castle) {
      var rf, rt;
      if (rec.castle === 'K') { rf = rec.color === 'w' ? 63 : 7; rt = rec.color === 'w' ? 61 : 5; }
      else { rf = rec.color === 'w' ? 56 : 0; rt = rec.color === 'w' ? 59 : 3; }
      var rookG = this.pieceMeshes.get(rf);
      if (rookG) {
        this.pieceMeshes.delete(rf);
        this.pieceMeshes.set(rt, rookG);
        rookG.userData.sq = rt;
        this._animateTo(rookG, rt, 0.24, gen);
      }
    }

    if (rec.promotion) {
      this._animateTo(mover, rec.to, 0.28, gen, function () {
        if (gen !== self.boardGen) return;
        self.pieceGroup.remove(mover);
        var newG = self._makePiece(rec.promotion, rec.color, rec.to);
        self.pieceGroup.add(newG);
        self.pieceMeshes.set(rec.to, newG);
      });
    } else {
      this._animateTo(mover, rec.to, 0.26, gen);
    }
  };

  Board3D.prototype._animateTo = function (group, toSq, dur, gen, onDone) {
    var self = this;
    var pos = squarePos(toSq);
    var from = group.position.clone();
    var to = new THREE.Vector3(pos.x, 0.12, pos.z);
    var t0 = performance.now();
    var durMs = dur * 1000;
    this._anims++;
    this._kick();

    function done() { self._anims--; self.invalidate(); }
    function step(now) {
      if (gen !== self.boardGen) { group.position.copy(to); done(); return; }
      var t = Math.min(1, (now - t0) / durMs);
      var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      group.position.lerpVectors(from, to, e);
      group.position.y = 0.12 + Math.sin(t * Math.PI) * 0.45;
      if (t < 1) requestAnimationFrame(step);
      else {
        group.position.copy(to);
        if (onDone) onDone();
        done();
      }
    }
    requestAnimationFrame(step);
  };

  Board3D.prototype._fadeOut = function (group, gen) {
    var self = this;
    var t0 = performance.now();
    this._anims++;
    this._kick();
    function done() { self._anims--; self.invalidate(); }
    function step(now) {
      if (gen !== self.boardGen) { self.pieceGroup.remove(group); done(); return; }
      var t = Math.min(1, (now - t0) / 200);
      var s = Math.max(0.001, 1 - t);
      group.scale.set(s, s, s);
      group.position.y = 0.12 - t * 0.1;
      if (t < 1) requestAnimationFrame(step);
      else { self.pieceGroup.remove(group); done(); }
    }
    requestAnimationFrame(step);
  };

  Board3D.prototype.setHighlights = function (hl) {
    function place(mesh, sq, y) {
      var pos = squarePos(sq);
      mesh.position.set(pos.x, y, pos.z);
      mesh.visible = true;
    }
    this.selOverlay.visible = false;
    this.lastFromOverlay.visible = false;
    this.lastToOverlay.visible = false;
    this.checkOverlay.visible = false;
    this.dotPool.forEach(function (d) { d.visible = false; });
    this.ringPool.forEach(function (r) { r.visible = false; });

    if (hl.lastMove) {
      place(this.lastFromOverlay, hl.lastMove.from, 0.123);
      place(this.lastToOverlay, hl.lastMove.to, 0.123);
    }
    if (hl.checkSq >= 0) place(this.checkOverlay, hl.checkSq, 0.124);
    if (hl.selected >= 0) place(this.selOverlay, hl.selected, 0.125);

    this.invalidate();
    var legal = hl.legal || [];
    var dots = 0, rings = 0;
    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      if (m.captured) {
        if (rings < this.ringPool.length) place(this.ringPool[rings++], m.to, 0.126);
      } else {
        if (dots < this.dotPool.length) place(this.dotPool[dots++], m.to, 0.126);
      }
    }
  };

  Board3D.prototype.flip = function () {
    this.flipped = !this.flipped;
    this.tTheta += Math.PI;
    this._kick();
  };

  // Zurück zur Grundansicht (auf kürzestem Weg drehen)
  Board3D.prototype.resetCamera = function () {
    var target = HOME_THETA + (this.flipped ? Math.PI : 0);
    var full = 2 * Math.PI;
    this.tTheta = target + full * Math.round((this.tTheta - target) / full);
    this.tPhi = HOME_PHI;
    this.tRadius = HOME_RADIUS;
    this._kick();
  };

  Board3D.prototype.resize = function () {
    var w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.invalidate();
  };

  // Feldmitte in Bildschirmkoordinaten ( fuer Tests/Debug )
  Board3D.prototype.squareToScreen = function (sq) {
    var pos = squarePos(sq);
    var v = new THREE.Vector3(pos.x, 0.12, pos.z);
    v.project(this.camera);
    var rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (v.x + 1) / 2 * rect.width,
      y: rect.top + (1 - v.y) / 2 * rect.height
    };
  };

  Board3D.prototype._initInput = function () {
    var self = this;
    var el = this.renderer.domElement;
    el.style.touchAction = 'none';

    var pointers = new Map();
    var dragging = false, moved = 0, lastX = 0, lastY = 0, pinchDist = 0;

    el.addEventListener('pointerdown', function (e) {
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetische Events */ }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        dragging = true; moved = 0;
        lastX = e.clientX; lastY = e.clientY;
      } else if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        dragging = false;
      }
    });

    el.addEventListener('pointermove', function (e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchDist > 0) {
          self.tRadius = Math.max(7, Math.min(26, self.tRadius * pinchDist / d));
          self._kick();
        }
        pinchDist = d;
        return;
      }
      if (!dragging) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) {
        self.tTheta -= dx * 0.0055;
        self.tPhi = Math.max(0.22, Math.min(1.32, self.tPhi - dy * 0.0045));
        el.style.cursor = 'grabbing';
        self._kick();
      }
    });

    function onUp(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = 0;
      if (dragging && moved <= 6 && pointers.size === 0) {
        self._click(e.clientX, e.clientY);
      }
      if (pointers.size === 0) {
        dragging = false;
        el.style.cursor = 'grab';
      }
    }
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', function (e) {
      pointers.delete(e.pointerId);
      dragging = false;
      pinchDist = 0;
    });

    el.addEventListener('wheel', function (e) {
      e.preventDefault();
      self.tRadius = Math.max(7, Math.min(26, self.tRadius * (1 + Math.sign(e.deltaY) * 0.09)));
      self._kick();
    }, { passive: false });
  };

  Board3D.prototype._click = function (clientX, clientY) {
    var rect = this.renderer.domElement.getBoundingClientRect();
    var ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(ndc, this.camera);
    var targets = this.squareMeshes.concat(this.pieceGroup.children);
    var hits = this._raycaster.intersectObjects(targets, true);
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object;
      while (o) {
        if (o.userData && o.userData.sq !== undefined) {
          this.onSquare(o.userData.sq);
          return;
        }
        o = o.parent;
      }
    }
    this.onSquare(-1);
  };

  /*
   * Zeichnen nur bei Bedarf: solange Kamera gleitet, Figuren animiert werden
   * oder die Schach-Markierung pulsiert. Sonst ruht die Schleife (spart
   * Akku/CPU). Ausgeblendete Ansicht (2D aktiv) zeichnet gar nicht.
   */
  Board3D.prototype.invalidate = function () {
    this._needsRender = true;
    this._kick();
  };

  Board3D.prototype._kick = function () {
    if (this._raf || !this._active) return;
    var self = this;
    this._raf = requestAnimationFrame(function () { self._raf = 0; self._frame(); });
  };

  Board3D.prototype.setActive = function (on) {
    this._active = !!on;
    if (this._active) { this.resize(); this.invalidate(); }
    else if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
  };

  Board3D.prototype._frame = function () {
    var dT = this.tTheta - this.theta, dP = this.tPhi - this.phi, dR = this.tRadius - this.radius;
    var moving = Math.abs(dT) > 1e-4 || Math.abs(dP) > 1e-4 || Math.abs(dR) > 1e-3;
    if (moving) {
      this.theta += dT * 0.12;
      this.phi += dP * 0.12;
      this.radius += dR * 0.12;
    } else {
      this.theta = this.tTheta; this.phi = this.tPhi; this.radius = this.tRadius;
    }

    var sp = Math.sin(this.phi), cp = Math.cos(this.phi);
    this.camera.position.set(
      this.radius * sp * Math.sin(this.theta),
      this.radius * cp,
      this.radius * sp * Math.cos(this.theta)
    );
    this.camera.lookAt(0, 0.2, 0);

    if (this.checkOverlay.visible) {
      this.checkOverlay.material.opacity = 0.45 + 0.2 * Math.sin(performance.now() * 0.005);
    }
    this.renderer.render(this.scene, this.camera);
    this._needsRender = false;

    if (moving || this._anims > 0 || this.checkOverlay.visible) this._kick();
  };

  window.Board3D = Board3D;
})();