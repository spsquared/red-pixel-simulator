const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createGameEnv() {
    const repoDir = path.resolve(__dirname, '..');
    const lsStore = new Map();
    const listeners = { load: [], DOMContentLoaded: [] };

    function makeCanvas() {
        const ctx = new Proxy({
            fillStyle: '',
            strokeStyle: '',
            globalAlpha: 1,
            lineWidth: 1,
            lineJoin: '',
            lineCap: '',
            font: '',
            textAlign: '',
            textBaseline: '',
            textRendering: '',
            globalCompositeOperation: '',
            imageSmoothingEnabled: false,
            createLinearGradient: () => ({ addColorStop: () => {} }),
            createRadialGradient: () => ({ addColorStop: () => {} }),
            createConicGradient: () => ({ addColorStop: () => {} }),
            measureText: () => ({ width: 10 }),
        }, {
            get(target, prop) {
                if (prop in target) return target[prop];
                return () => {};
            }
        });
        return {
            width: 800,
            height: 800,
            getContext: () => ctx,
            toDataURL: () => '',
            addEventListener: () => {},
            style: { setProperty: () => {} },
        };
    }

    function makeElement(id) {
        return Object.assign({
            id,
            style: { setProperty: () => {} },
            classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
            addEventListener: () => {},
            removeEventListener: () => {},
            appendChild: function (child) { this.children.push(child); return child; },
            append: () => {},
            prepend: () => {},
            remove: () => {},
            getBoundingClientRect: () => ({ width: 100, height: 100, top: 0, left: 0 }),
            matches: () => false,
            scrollTo: () => {},
            value: '',
            innerText: '',
            innerHTML: '',
            disabled: false,
            title: '',
            click: () => {},
            children: [],
        }, makeCanvas());
    }

    const documentObj = {
        getElementById: (id) => makeElement(id),
        createElement: (tag) => tag === 'canvas' ? makeCanvas() : makeElement(tag),
        addEventListener: (ev, fn) => {
            if (listeners[ev]) listeners[ev].push(fn);
        },
        removeEventListener: () => {},
        hasFocus: () => true,
        querySelectorAll: () => [],
        querySelector: () => null,
        body: makeElement('body'),
        onkeydown: null,
        onkeyup: null,
        onmousedown: null,
        onmouseup: null,
        onmousemove: null,
    };

    const context = {
        console,
        Math,
        Date,
        Set,
        Map,
        Array,
        Object,
        JSON,
        Number,
        String,
        Boolean,
        Error,
        Promise,
        isFinite,
        parseInt,
        parseFloat,
        setTimeout,
        clearTimeout,
        setInterval: () => 0,
        clearInterval,
        performance: { now: () => Date.now() },
        OffscreenCanvas: undefined,
        Image: class {
            constructor(w, h) {
                this.width = w;
                this.height = h;
                this.src = '';
                this.style = {};
            }
        },
        FileReader: class {},
        Audio: class {
            play() {}
            pause() {}
            cloneNode() { return this; }
            addEventListener() {}
        },
        AudioContext: class {
            createGain() {
                return { connect: () => {}, gain: { value: 1, setValueAtTime: () => {} } };
            }
            createOscillator() {
                return {
                    type: '',
                    frequency: { setValueAtTime: () => {}, value: 0 },
                    connect: () => {},
                    start: () => {},
                    stop: () => {},
                };
            }
        },
        perlinNoise3d: function () {
            return { get: () => 0.5, noiseSeed: () => {} };
        },
        io: () => ({ on: () => {}, emit: () => {}, off: () => {}, disconnect: () => {} }),
        rpResetCanvases: () => {},
        updatePixelAmount: () => {},
        resolveQueuedPixelAmountUpdates: () => {},
        resetPixelAmounts: () => {},
        getPixelAmounts: () => ({}),
        stopAllMusicPixels: () => {},
        pauseMusicPixels: () => {},
        resumeMusicPixels: () => {},
        musicPixel: () => {},
        updateTimeControlButtons: () => {},
        triggerWin: () => {},
        transitionToGame: (cb) => cb(),
        transitionToMenu: () => {},
        modal: async () => true,
        pixelSelectors: new Proxy({}, {
            get: () => ({
                box: { style: {}, onclick: () => {}, click: () => {}, onmouseover: () => {} },
                keybind: { innerText: '' },
            })
        }),
        pixelKeybinds: {},
        sounds: new Proxy({}, { get: () => () => {} }),
        navigator: {},
        XMLHttpRequest: class {
            open() {}
            send() {}
            addEventListener() {}
        },
        location: { hostname: 'localhost' },
        inMenuScreen: true,
        inWinScreen: false,
        acceptInputs: true,
        window: null,
        document: documentObj,
        localStorage: {
            getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
            setItem: (k, v) => lsStore.set(k, String(v)),
            removeItem: (k) => lsStore.delete(k),
            key: (i) => Array.from(lsStore.keys())[i] ?? null,
            get length() { return lsStore.size; },
        },
        innerWidth: 1200,
        innerHeight: 800,
        btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
        atob: (s) => Buffer.from(s, 'base64').toString('binary'),
        LZString: null,
        addEventListener: (ev, fn) => {
            if (listeners[ev]) listeners[ev].push(fn);
        },
        removeEventListener: () => {},
        requestAnimationFrame: () => {},
    };
    context.window = context;
    vm.createContext(context);

    const scripts = [
        'lz-string.min.js',
        'perlin-noise-3d.min.js',
        'ellipse.js',
        'cubic-bezier.js',
        'pixsim-api.js',
        'random.js',
        'sound.js',
        'game.js',
        'pixels.js',
        'puzzles.js',
        'redprint.js',
        'menu.js',
    ];
    for (const file of scripts) {
        vm.runInContext(fs.readFileSync(path.join(repoDir, file), 'utf8'), context, { filename: file });
    }
    for (const fn of listeners.DOMContentLoaded) fn({});
    for (const fn of listeners.load) fn({});

    return {
        run: (code) => vm.runInContext(code, context),
        lsStore,
    };
}

function keyEvent(key, opts = {}) {
    return {
        key,
        ctrlKey: !!opts.ctrlKey,
        altKey: !!opts.altKey,
        metaKey: !!opts.metaKey,
        shiftKey: !!opts.shiftKey,
        target: { matches: () => false, blur: () => {} },
        preventDefault: () => {},
    };
}

test('Issue #8: cannot paste while a puzzle level is running', () => {
    const env = createGameEnv();
    env.lsStore.clear();
    const res = env.run(`
        createGrid(10, 10);
        sandboxMode = false;
        inResetState = false;
        PixSimAPI.inGame = false;
        inMenuScreen = false;
        inWinScreen = false;
        acceptInputs = true;
        fastSimulation = false;
        mouseOver = true;
        currentPuzzle.id = 'issue8-level';
        currentPuzzle.completed = false;
        pixelAmounts.crate = 5;
        placeableGrid[5][5] = true;
        grid[5][5] = pixNum.AIR;
        selection.grid = [[pixNum.CRATE]];
        brush.isSelection = true;
        brush.mouseButton = 0;
        mXGrid = 5;
        mYGrid = 5;
        updateBrush();
        ({
            cell: numPixels[grid[5][5]].id,
            crateCount: pixelAmounts.crate,
        });
    `);
    assert.equal(res.cell, 'air');
    assert.equal(res.crateCount, 5);
    assert.equal(env.lsStore.has('challenge-issue8-level'), false);
});

test('Issue #8: Ctrl+V, Ctrl+X, and Backspace do not modify or enter paste mode while a level is running', () => {
    const env = createGameEnv();
    env.run(`
        createGrid(10, 10);
        sandboxMode = false;
        inResetState = false;
        PixSimAPI.inGame = false;
        inMenuScreen = false;
        inWinScreen = false;
        acceptInputs = true;
        currentPuzzle.id = 'issue8-keys';
        window.localStorage.setItem('clipboard', LZString.compressToBase64(JSON.stringify([[pixNum.CRATE]])));

        placeableGrid[4][4] = true;
        grid[4][4] = pixNum.GOAL;
        pixelAmounts.goal = 0;

        selection.x1 = 4; selection.y1 = 4;
        selection.x2 = 4; selection.y2 = 4;
        selection.show = true;
        brush.isSelection = false;
    `);

    const onkeydown = env.run('document.onkeydown');
    onkeydown(keyEvent('v', { ctrlKey: true }));
    assert.equal(env.run('brush.isSelection'), false);

    onkeydown(keyEvent('x', { ctrlKey: true }));
    assert.equal(env.run('numPixels[grid[4][4]].id'), 'goal');
    assert.equal(env.run('pixelAmounts.goal'), 0);

    onkeydown(keyEvent('Backspace'));
    assert.equal(env.run('numPixels[grid[4][4]].id'), 'goal');
    assert.equal(env.run('pixelAmounts.goal'), 0);
});

test('Regression: pasting, cutting, and deleting still work in level reset state and sandbox mode', () => {
    const env = createGameEnv();
    env.lsStore.clear();

    // Level reset state
    const levelReset = env.run(`
        createGrid(10, 10);
        sandboxMode = false;
        inResetState = true;
        PixSimAPI.inGame = false;
        inMenuScreen = false;
        inWinScreen = false;
        acceptInputs = true;
        fastSimulation = false;
        mouseOver = true;
        currentPuzzle.id = 'issue8-reset';
        currentPuzzle.completed = false;
        pixelAmounts.crate = 3;
        pixelAmounts.air = Infinity;
        placeableGrid[5][5] = true;
        grid[5][5] = pixNum.AIR;
        window.localStorage.setItem('clipboard', LZString.compressToBase64(JSON.stringify([[pixNum.CRATE]])));
        ({ ok: true });
    `);
    assert.equal(levelReset.ok, true);

    const onkeydown = env.run('document.onkeydown');
    onkeydown(keyEvent('v', { ctrlKey: true }));
    assert.equal(env.run('brush.isSelection'), true);

    const afterPaste = env.run(`
        brush.mouseButton = 0;
        mXGrid = 5;
        mYGrid = 5;
        updateBrush();
        ({
            cell: numPixels[grid[5][5]].id,
            crateCount: pixelAmounts.crate,
        });
    `);
    assert.equal(afterPaste.cell, 'crate');
    assert.equal(afterPaste.crateCount, 2);
    assert.equal(env.lsStore.has('challenge-issue8-reset'), true);

    // Cut in reset state
    env.run(`
        brush.isSelection = false;
        brush.mouseButton = -1;
        selection.x1 = 5; selection.y1 = 5;
        selection.x2 = 5; selection.y2 = 5;
        selection.show = true;
    `);
    onkeydown(keyEvent('x', { ctrlKey: true }));
    assert.equal(env.run('numPixels[grid[5][5]].id'), 'air');
    assert.equal(env.run('pixelAmounts.crate'), 3);

    // Sandbox mode while running (inResetState = false)
    const sandboxRun = env.run(`
        createGrid(10, 10);
        sandboxMode = true;
        inResetState = false;
        PixSimAPI.inGame = false;
        inMenuScreen = false;
        inWinScreen = false;
        acceptInputs = true;
        fastSimulation = false;
        mouseOver = true;
        selection.grid = [[pixNum.CRATE]];
        brush.isSelection = true;
        brush.mouseButton = 0;
        mXGrid = 2;
        mYGrid = 2;
        updateBrush();
        numPixels[grid[2][2]].id;
    `);
    assert.equal(sandboxRun, 'crate');
});

test('Issue #8: goal moved during level simulation cannot be persisted via paste or harvested into inventory', () => {
    const env = createGameEnv();
    env.lsStore.clear();
    const res = env.run(`
        createGrid(10, 10);
        sandboxMode = false;
        PixSimAPI.inGame = false;
        inMenuScreen = false;
        inWinScreen = false;
        acceptInputs = true;
        fastSimulation = false;
        slowSimulation = false;
        simulationPaused = false;
        mouseOver = true;
        inResetState = true;
        currentPuzzle.id = 'issue8-goal-cheat';
        currentPuzzle.completed = false;
        pixelAmounts.crate = 2;
        pixelAmounts.goal = 0;

        // Goal starts on non-placeable cell (4, 3); pusher pushes it onto placeable cell (4, 4)
        placeableGrid[3][4] = false;
        placeableGrid[4][4] = true;
        placeableGrid[2][4] = false;
        placeableGrid[6][6] = true;
        grid[0][0] = pixNum.MONSTER;
        grid[2][4] = pixNum.PISTON_DOWN;
        grid[3][4] = pixNum.GOAL;
        grid[4][4] = pixNum.AIR;
        grid[6][6] = pixNum.AIR;

        // Advance one tick so simulation runs and goal moves onto placeable cell (4, 4)
        lastTick = 0;
        updateTick();
        const goalMoved = grid[4][4] === pixNum.GOAL;
        const resetStateAfterTick = inResetState;

        // Attempt to paste while running
        selection.grid = [[pixNum.CRATE]];
        brush.isSelection = true;
        brush.mouseButton = 0;
        mXGrid = 6;
        mYGrid = 6;
        updateBrush();

        ({
            goalMoved,
            resetStateAfterTick,
            pastedCell: numPixels[grid[6][6]].id,
        });
    `);
    assert.equal(res.goalMoved, true);
    assert.equal(res.resetStateAfterTick, false);
    assert.equal(res.pastedCell, 'air');
    assert.equal(env.lsStore.has('challenge-issue8-goal-cheat'), false);
});
