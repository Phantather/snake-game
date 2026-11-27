'use strict'

// ── Константы поля ──────────────────────────────────────────────
// Канвас 608x608 = CELLS * BOX. Фон рисуется кодом, поэтому играбельна
// вся сетка целиком: никаких смещений под рамку картинки больше нет.
const BOX = 32
const CELLS = 19

const TICK_START = 130   // мс на шаг в начале партии
const TICK_MIN = 70      // быстрее этого не разгоняемся
const TICK_STEP = 2      // на столько мс ускоряемся за каждую съеденную еду

const BEST_KEY = 'snake.best'

const DIRECTIONS = {
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 }
}

const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' }

const KEY_TO_DIR = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    a: 'left', d: 'right', w: 'up', s: 'down',
    ф: 'left', в: 'right', ц: 'up', ы: 'down'
}

// ── DOM ─────────────────────────────────────────────────────────
const canvas = document.getElementById('game')
const ctx = canvas.getContext('2d')

const ui = {
    score: document.getElementById('score'),
    best: document.getElementById('best'),
    version: document.getElementById('version'),
    overlay: document.getElementById('overlay'),
    kicker: document.getElementById('overlay-kicker'),
    title: document.getElementById('overlay-title'),
    overlayScore: document.getElementById('overlay-score'),
    hint: document.getElementById('overlay-hint'),
    action: document.getElementById('action'),
    board: document.querySelector('.board')
}

// ── Состояние ───────────────────────────────────────────────────
// 'start' | 'playing' | 'paused' | 'over'
let state = 'start'
let snake = []
let dir = 'right'
let queued = []          // буфер нажатий: быстрые повороты не теряются
let food = { x: 0, y: 0 }
let score = 0
let best = loadBest()
let tickMs = TICK_START
let accumulator = 0
let lastFrame = 0

function loadBest () {
    try {
        return Number(localStorage.getItem(BEST_KEY)) || 0
    } catch (e) {
        return 0 // приватный режим / заблокированные куки
    }
}

function saveBest (value) {
    try {
        localStorage.setItem(BEST_KEY, String(value))
    } catch (e) {
        /* не критично — просто не сохраним рекорд */
    }
}

// ── Партия ──────────────────────────────────────────────────────
function resetGame () {
    const midY = Math.floor(CELLS / 2)
    snake = [
        { x: 4, y: midY },
        { x: 3, y: midY },
        { x: 2, y: midY }
    ]
    dir = 'right'
    queued = []
    score = 0
    tickMs = TICK_START
    accumulator = 0
    placeFood()
    renderScore()
}

function startGame () {
    resetGame()
    state = 'playing'
    hideOverlay()
}

// Еда не должна появляться под змейкой: собираем свободные клетки и
// выбираем из них. Поле маленькое (361 клетка), так что это дешево.
function placeFood () {
    const taken = new Set(snake.map(cellKey))
    const free = []

    for (let y = 0; y < CELLS; y++) {
        for (let x = 0; x < CELLS; x++) {
            const cell = { x, y }
            if (!taken.has(cellKey(cell))) free.push(cell)
        }
    }

    if (free.length === 0) return // поле заполнено целиком — победа
    food = free[Math.floor(Math.random() * free.length)]
}

function cellKey (cell) {
    return cell.x + ':' + cell.y
}

function step () {
    if (queued.length > 0) dir = queued.shift()

    const vector = DIRECTIONS[dir]
    const head = { x: snake[0].x + vector.x, y: snake[0].y + vector.y }

    if (head.x < 0 || head.x >= CELLS || head.y < 0 || head.y >= CELLS) {
        return gameOver()
    }

    const eating = head.x === food.x && head.y === food.y
    // Если не едим, хвост на этом же шаге уйдёт — значит, в него можно войти.
    const body = eating ? snake : snake.slice(0, -1)
    if (body.some(part => part.x === head.x && part.y === head.y)) {
        return gameOver()
    }

    snake.unshift(head)

    if (eating) {
        score++
        tickMs = Math.max(TICK_MIN, tickMs - TICK_STEP)
        placeFood()
        renderScore()
    } else {
        snake.pop()
    }
}

function gameOver () {
    state = 'over'

    if (score > best) {
        best = score
        saveBest(best)
        renderScore()
    }

    showOverlay({
        kicker: 'Партия окончена',
        title: score > 0 && score === best ? 'Новый рекорд!' : 'Игра окончена',
        score: 'Счёт: <strong>' + score + '</strong> · Рекорд: <strong>' + best + '</strong>',
        button: 'Играть снова',
        hint: 'Enter или Space — быстрый рестарт'
    })
}

function togglePause () {
    if (state === 'playing') {
        state = 'paused'
        showOverlay({
            kicker: 'Пауза',
            title: 'Передышка',
            score: 'Счёт: <strong>' + score + '</strong>',
            button: 'Продолжить',
            hint: 'Space — вернуться в игру'
        })
    } else if (state === 'paused') {
        state = 'playing'
        accumulator = 0
        hideOverlay()
    }
}

// ── UI ──────────────────────────────────────────────────────────
function renderScore () {
    ui.score.textContent = score
    ui.best.textContent = best
}

function showOverlay (opts) {
    ui.kicker.textContent = opts.kicker
    ui.title.textContent = opts.title
    ui.hint.textContent = opts.hint
    ui.action.textContent = opts.button

    if (opts.score) {
        ui.overlayScore.innerHTML = opts.score
        ui.overlayScore.hidden = false
    } else {
        ui.overlayScore.hidden = true
    }

    ui.overlay.hidden = false
}

function hideOverlay () {
    ui.overlay.hidden = true
}

// ── Отрисовка ───────────────────────────────────────────────────
function draw () {
    drawField()
    drawFood()
    drawSnake()
}

function drawField () {
    ctx.fillStyle = '#0b1220'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)'
    ctx.lineWidth = 1

    for (let i = 1; i < CELLS; i++) {
        const pos = i * BOX + 0.5
        ctx.beginPath()
        ctx.moveTo(pos, 0)
        ctx.lineTo(pos, canvas.height)
        ctx.moveTo(0, pos)
        ctx.lineTo(canvas.width, pos)
        ctx.stroke()
    }
}

function drawFood () {
    const cx = food.x * BOX + BOX / 2
    const cy = food.y * BOX + BOX / 2
    // Лёгкая пульсация, чтобы еда читалась на сетке.
    const pulse = 1 + Math.sin(performance.now() / 260) * 0.08
    const radius = BOX * 0.3 * pulse

    ctx.save()
    ctx.shadowColor = '#ff5d7a'
    ctx.shadowBlur = 18
    ctx.fillStyle = '#ff5d7a'
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
    ctx.beginPath()
    ctx.arc(cx - radius * 0.3, cy - radius * 0.35, radius * 0.26, 0, Math.PI * 2)
    ctx.fill()
}

function drawSnake () {
    for (let i = snake.length - 1; i >= 0; i--) {
        const part = snake[i]
        const x = part.x * BOX
        const y = part.y * BOX
        const inset = i === 0 ? 1 : 2.5
        // Хвост заметно темнее головы — видно направление движения.
        const fade = snake.length > 1 ? i / (snake.length - 1) : 0

        ctx.save()
        if (i === 0) {
            ctx.shadowColor = '#35e08a'
            ctx.shadowBlur = 16
            ctx.fillStyle = '#5bffad'
        } else {
            ctx.fillStyle = mixGreen(fade)
        }
        roundRect(x + inset, y + inset, BOX - inset * 2, BOX - inset * 2, i === 0 ? 9 : 7)
        ctx.fill()
        ctx.restore()
    }

    drawEyes()
}

function mixGreen (fade) {
    const light = 68 - fade * 32   // 68% → 36%
    const sat = 72 - fade * 18
    return 'hsl(152, ' + sat.toFixed(0) + '%, ' + light.toFixed(0) + '%)'
}

function drawEyes () {
    const head = snake[0]
    const vector = DIRECTIONS[dir]
    const cx = head.x * BOX + BOX / 2
    const cy = head.y * BOX + BOX / 2

    // Глаза смещаем вперёд по направлению и разводим перпендикулярно ему.
    const forward = BOX * 0.17
    const side = BOX * 0.2
    const px = -vector.y
    const py = vector.x

    ctx.fillStyle = '#04140c'
    for (const sign of [-1, 1]) {
        ctx.beginPath()
        ctx.arc(
            cx + vector.x * forward + px * side * sign,
            cy + vector.y * forward + py * side * sign,
            BOX * 0.075,
            0,
            Math.PI * 2
        )
        ctx.fill()
    }
}

function roundRect (x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
        ctx.beginPath()
        ctx.roundRect(x, y, w, h, r)
        return
    }

    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
}

// ── Цикл ────────────────────────────────────────────────────────
// requestAnimationFrame + аккумулятор: шаги идут с фиксированным
// темпом tickMs, а перерисовка — каждый кадр (нужно для пульсации еды).
function loop (now) {
    const delta = now - lastFrame
    lastFrame = now

    if (state === 'playing') {
        accumulator += delta
        // Подстраховка от долгих фоновых пауз: не отыгрываем сотни шагов разом.
        if (accumulator > tickMs * 4) accumulator = tickMs

        while (state === 'playing' && accumulator >= tickMs) {
            accumulator -= tickMs
            step()
        }
    }

    draw()
    requestAnimationFrame(loop)
}

// ── Управление ──────────────────────────────────────────────────
function turn (next) {
    const last = queued.length > 0 ? queued[queued.length - 1] : dir
    if (next === last || next === OPPOSITE[last]) return
    if (queued.length < 2) queued.push(next)
}

function onAction () {
    if (state === 'playing') return
    if (state === 'paused') togglePause()
    else startGame()
    ui.action.blur()
}

document.addEventListener('keydown', event => {
    const direction = KEY_TO_DIR[event.key] || KEY_TO_DIR[event.key.toLowerCase()]

    if (direction) {
        event.preventDefault() // иначе страница скроллится стрелками
        if (state === 'playing') turn(direction)
        else if (state === 'start') startGame()
        return
    }

    if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault() // и заодно не даём Space «нажать» кнопку повторно
        if (state === 'playing' || state === 'paused') togglePause()
        else onAction()
        return
    }

    if (event.key === 'Enter' && state !== 'playing') {
        event.preventDefault()
        onAction()
    }
})

ui.action.addEventListener('click', onAction)

// Свайпы для телефона.
let touchStart = null

ui.board.addEventListener('touchstart', event => {
    const touch = event.changedTouches[0]
    touchStart = { x: touch.clientX, y: touch.clientY }
}, { passive: true })

ui.board.addEventListener('touchmove', event => {
    if (touchStart) event.preventDefault() // не скроллим страницу во время свайпа
}, { passive: false })

ui.board.addEventListener('touchend', event => {
    if (!touchStart) return

    const touch = event.changedTouches[0]
    const dx = touch.clientX - touchStart.x
    const dy = touch.clientY - touchStart.y
    touchStart = null

    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return // это тап, а не свайп

    const direction = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'right' : 'left')
        : (dy > 0 ? 'down' : 'up')

    if (state === 'playing') turn(direction)
    else if (state === 'start') startGame()
}, { passive: true })

// Ушли со вкладки — ставим на паузу, чтобы не вернуться к проигранной партии.
window.addEventListener('blur', () => {
    if (state === 'playing') togglePause()
})

// ── Старт ───────────────────────────────────────────────────────
const versionMeta = document.querySelector('meta[name="app-version"]')
ui.version.textContent = 'v' + (versionMeta ? versionMeta.content : '0.0.0')

resetGame()
state = 'start'
showOverlay({
    kicker: 'Готовы?',
    title: 'Snake',
    score: best > 0 ? 'Ваш рекорд: <strong>' + best + '</strong>' : '',
    button: 'Играть',
    hint: 'Стрелки или WASD — движение, Space — пауза'
})

lastFrame = performance.now()
requestAnimationFrame(loop)
