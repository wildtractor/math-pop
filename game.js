// ─── ELEMENTS ─────────────────────────
const questionEl = document.getElementById("question");
const answersEl = document.getElementById("answers");
const healthEl = document.getElementById("health");
const endScreen = document.getElementById("endScreen");
const endMessage = document.getElementById("endMessage");
const restartBtn = document.getElementById("restartBtn");
const scoreEl = document.getElementById("score");
const gridBoard = document.getElementById("gridBoard");
const fallArea = document.getElementById("fallArea");
const fallBubble = document.getElementById("fallBubble");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const speedSlider = document.getElementById("speedSlider");
const modeGridBtn = document.getElementById("modeGrid");
const volumeSlider = document.getElementById("volumeSlider");
const nextTableBtn = document.getElementById("nextTableBtn");
const volumeIcon = document.getElementById("volumeIcon");
const replayBtn = document.getElementById("replayBtn");
const quitBtn = document.getElementById("quitBtn");

const settingsScreen = document.getElementById("settingsScreen");
const settingsPlayerName = document.getElementById("settingsPlayerName");
const settingsScoreList = document.getElementById("settingsScoreList");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const setPlayerNameBtn = document.getElementById("setPlayerNameBtn");
const playerNameDisplay = document.getElementById("playerNameDisplay");
const removePlayerBtn = document.getElementById("removePlayerBtn");
const settingsTitle = document.getElementById("settingsTitle");
const emptyHint = document.getElementById("emptyHint");
const idleBubblesContainer = document.getElementById("idleBubbles");
const MAX_IDLE_BUBBLES = 12; // 👈 safe number (10–15 is ideal)


const controlsPanel = document.getElementById("controlsPanel");

function hideControls() {
  controlsPanel.style.display = "none";
}

function showControls() {
  controlsPanel.style.display = "flex";
}

function syncStopButton() {
  stopBtn.classList.toggle("hidden", appState !== "running" || gameState === "idle");
}

function syncControlsVisibility() {
  syncStopButton();
  if (appState === "welcome") {
    hideControls();
  } else {
    showControls();
  }
}





// ─── AUDIO STATE ──────────────────────
let masterVolume = 0.7;
let audioUnlocked = false;

const sounds = {
  pop: new Audio("sounds/pop.wav"),
  fail: new Audio("sounds/fail.wav"),
  wrong: new Audio("sounds/wrong.mp3"),
  gameover: new Audio("sounds/gameover.wav"),
  click: new Audio("sounds/click.wav")
};

// Pre-decode the original button sound for low-latency playback.
let clickContext = null;
let clickBuffer = null;
const ClickAudioContext = typeof window !== "undefined" &&
  (window.AudioContext || window.webkitAudioContext);

if (ClickAudioContext && typeof fetch === "function") {
  try {
    clickContext = new ClickAudioContext({ latencyHint: "interactive" });
    fetch("sounds/click.wav")
      .then(response => {
        if (!response.ok) throw new Error("Click sound unavailable");
        return response.arrayBuffer();
      })
      .then(bytes => clickContext.decodeAudioData(bytes))
      .then(buffer => { clickBuffer = buffer; })
      .catch(() => {}); // Keep the HTML audio fallback available.
  } catch (_) { clickContext = null; }
}
sounds.click.preload = "auto";

// ─── GAME STATE ───────────────────────
let mode = "table";
let nameJustSaved = false;
let table = 1;
let selectedTable = null;
let multiplier = 1;
let health = 10;
let score = 0;
let solvedCount = 0;
let fallSpeed = 2;
let gameState = "idle";
let tableQueue = [];
let bubbleY = 0;
let falling = false;
let animationId = null;     // Only once
let currentFallValue = null;// Only once
let spawnTimeout = null;
let bubblePending = false;
let failedCount = 0;
let idleBubbleTimer = null;
let leaderboard = Object.assign(Object.create(null),
  JSON.parse(localStorage.getItem("mathPopLeaderboard")) || {});
let recentPlayers = JSON.parse(localStorage.getItem("mathPopRecentPlayers")) || [];
  // ─── PLAYER STATE ─────────────────────
  let currentPlayer =
    localStorage.getItem("mathPop_Name") || "Guest";
    // 🔁 Sync score on page load
    score = leaderboard[currentPlayer] || 0;
    updateScoreUI();

  let pressedTiles = new Set();
  let appState = "welcome"; // "welcome" | "ready" | "running"
// 🔴 Clear any previous green selection
document
  .querySelectorAll(".score-list li")
  .forEach(li => li.classList.remove("active"));


  const closeSettingsOnlyBtn = document.getElementById("closeSettingsOnlyBtn");

  if (closeSettingsOnlyBtn) {
    closeSettingsOnlyBtn.onclick = () => {
      playSound("click");          // optional
      settingsScreen.classList.add("hidden");
    };
  }


function startIdleBubbles() {
  appState = "welcome";
  syncControlsVisibility();

  stopIdleBubbles(); // clear existing
  idleBubblesContainer.classList.remove("hidden");

  idleBubbleTimer = setInterval(spawnIdleBubble, 1200);
}


function stopIdleBubbles() {
  clearInterval(idleBubbleTimer);
  idleBubbleTimer = null;
  idleBubblesContainer.innerHTML = "";
}



function spawnIdleBubble() {
  if (idleBubblesContainer.children.length >= MAX_IDLE_BUBBLES) {
    return;
  }

  const bubble = document.createElement("div");
  bubble.className = "idle-bubble";

  // 🟢 RANDOM SIZE: 70px to 110px
  const size = 70 + Math.random() * 40;
  bubble.style.width = bubble.style.height = size + "px";
  bubble.style.fontSize = (size * 0.4) + "px";

  // 🟢 RANDOM PLACE: Pick any X and Y coordinate on the board
  bubble.style.left = (Math.random() * 80 + 5) + "%";
  bubble.style.top = (Math.random() * 110 + 10) + "%";

  // 🟢 RANDOM DRIFT: Randomize speed and starting direction
  bubble.style.animationDuration = (8 + Math.random() * 6) + "s";
  bubble.style.animationDelay = "-" + (Math.random() * 10) + "s"; // Starts at a random frame

  bubble.textContent = Math.floor(Math.random() * 9) + 1;
  bubble.onclick = () => handlePop(bubble, true);

  // Auto-pop logic
  const lifeSpan = 9000 + Math.random() * 5000;
  setTimeout(() => {
    if (bubble.parentNode) handlePop(bubble, false);
  }, lifeSpan);

  idleBubblesContainer.appendChild(bubble);
}

function handlePop(bubble, playSnd) {
  if (playSnd) playSound("pop");

  // Pop animation
  bubble.style.pointerEvents = "none";
  bubble.style.transform = "scale(1.8)";
  bubble.style.opacity = "0";
  bubble.style.transition = "transform 0.3s, opacity 0.3s";

  setTimeout(() => {
    bubble.remove();
    // Only respawn if we are still on the welcome screen
    if (appState === "welcome") spawnIdleBubble();
  }, 300);
}
function enterWelcomeState() {
  appState = "welcome";
  syncControlsVisibility();
  // Title
  if (settingsTitle) {
    settingsTitle.textContent = "👋 Welcome";
  }
  // Stop everything
  stopGameplay();
  gameState = "idle";

  // Hide gameplay
  fallArea.classList.add("hidden");
  gridBoard.classList.add("hidden");
  answersEl.classList.add("hidden");
  questionEl.textContent = "";

  // Show welcome (settings screen)
  settingsScreen.classList.remove("hidden");

  // Reset Play button
  startBtn.querySelector("span").textContent = "play_arrow";
  startIdleBubbles();
}

function syncPlayerUI() {
  if (playerNameDisplay) {
    playerNameDisplay.textContent = currentPlayer;
  }
}

function setCurrentPlayer(name) {
  currentPlayer = name;
  localStorage.setItem("mathPop_Name", name);

  // 🔑 LOAD last known score for this player
  score = leaderboard[name] || 0;
  updateScoreUI();

  if (playerNameDisplay) {
    playerNameDisplay.textContent = name;
  }
  updateRemovePlayerButton();
}




function switchToPlayer(name) {
  if (leaderboard[name] === undefined) return;

setCurrentPlayer(name);

  openSettings(); // refresh UI
}

function setActivePlayer(name) {
  // create if missing
  if (leaderboard[name] === undefined) {
    leaderboard[name] = 0;
  }

  // update current
 setCurrentPlayer(name);

  // update recent players
  recentPlayers = recentPlayers.filter(p => p.name !== name);
  recentPlayers.unshift({ name, score: leaderboard[name] });
  recentPlayers = recentPlayers.slice(0, 5);

  // persist
  localStorage.setItem(
    "mathPopLeaderboard",
    JSON.stringify(leaderboard)
  );
  localStorage.setItem(
    "mathPopRecentPlayers",
    JSON.stringify(recentPlayers)
  );
}


// ─── PLAYER & RECORD LOGIC ──────────────

function renderLeaderboard() {
    settingsScoreList.innerHTML = "";
    const sorted = Object.entries(leaderboard)
        .sort((a, b) => b[1] - a[1]) // Sort by score
        .slice(0, 5); // Top 5

    sorted.forEach(([name, best]) => {
        const li = document.createElement("li");
        li.style.padding = "4px 0";
        li.textContent = `⭐ ${name}: ${best} pts`;
        settingsScoreList.appendChild(li);
    });
}

// ─── UPDATE SCORE RECORD ────────────────
function updateHighscore() {
    if (score > (leaderboard[currentPlayer] || 0)) {
        leaderboard[currentPlayer] = score;
        localStorage.setItem("mathPopLeaderboard", JSON.stringify(leaderboard));
    }
}

// ─── INITIALIZATION ───────────────────
function syncSliderFill(slider) {
  const min = Number(slider.min) || 0;
  const max = Number(slider.max) || 100;
  const value = Number(slider.value);
  const percent = ((value - min) / (max - min)) * 100;
  slider.style.setProperty("--value", `${percent}%`);
}
syncSliderFill(volumeSlider);
syncSliderFill(speedSlider);

// ─── AUDIO HELPERS ────────────────────
function playSound(name) {
  if (masterVolume === 0) return;
  if (name === "click" && clickContext) {
    try {
      if (clickContext.state === "suspended" || clickContext.state === "interrupted") {
        clickContext.resume().catch(() => {});
      }
      if (clickBuffer && clickContext.state === "running") {
        const source = clickContext.createBufferSource();
        const gain = clickContext.createGain();
        source.buffer = clickBuffer;
        gain.gain.value = masterVolume;
        source.connect(gain);
        gain.connect(clickContext.destination);
        source.onended = () => { source.disconnect(); gain.disconnect(); };
        source.start(0);
        return;
      }
    } catch (_) { /* Fall back to the original player. */ }
  }
  const sound = sounds[name];
  if (!sound) return;
  sound.currentTime = 0;
  sound.volume = masterVolume;
  sound.play().catch(() => {});
}

function unlockAudio() {
  if (audioUnlocked) return;
  Object.entries(sounds).forEach(([name, sound]) => {
    if (name === "click") return; // Do not interrupt the actual button click.
    sound.play().then(() => { sound.pause(); sound.currentTime = 0; }).catch(() => {});
  });
  audioUnlocked = true;
}

// ─── CORE GAME LOGIC ──────────────────
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

// Keep an answered bubble distinct from one paused while still falling.
function stopGameplay() {
  falling = false;
  cancelAnimationFrame(animationId);
  animationId = null;
  clearTimeout(spawnTimeout);
  spawnTimeout = null;
  bubblePending = false;
}

function pauseGame() {
  if (gameState !== "running") return;
  falling = false;
  gameState = "paused";
  cancelAnimationFrame(animationId);
  clearTimeout(spawnTimeout);
  spawnTimeout = null;
  startBtn.querySelector("span").textContent = "play_arrow";
}

function resumeGame() {
  if (gameState !== "paused") return;
  gameState = "running";
  syncStopButton();
  startBtn.querySelector("span").textContent = "pause";
  if (bubblePending) {
    spawnBubble();
  } else {
    falling = true;
    cancelAnimationFrame(animationId);
    animationId = requestAnimationFrame(fallLoop);
  }
}

function startGame() {
stopIdleBubbles();
emptyHint.classList.add("hidden");

  stopGameplay();
  appState = "running";
  gameState = "running";
  syncStopButton();
  startBtn.querySelector("span").textContent = "pause";
  endScreen.classList.add("hidden");
  health = 10;
  solvedCount = 0;
  failedCount = 0;
  healthEl.textContent = health;
  fallArea.classList.remove("hidden");

  if (mode === "table") {
    gridBoard.classList.add("hidden");
    gridBoard.innerHTML = "";
    answersEl.classList.remove("hidden");
    questionEl.classList.remove("hidden");

    tableQueue = Array.from({ length: 12 }, (_, i) => i + 1);
    shuffle(tableQueue);
    buildTableRow();
  } else {
    answersEl.classList.add("hidden");
    answersEl.innerHTML = "";
    questionEl.classList.add("hidden");
    gridBoard.classList.remove("hidden");
    buildGrid();
  }
  spawnBubble();
}

function spawnBubble() {
  if (gameState !== "running") return;
  clearTimeout(spawnTimeout);
  spawnTimeout = null;
  bubblePending = false;
  fallBubble.style.transform = "translateX(-50%) scale(1)";
  // Grid mistakes are retryable on the next target.
  gridBoard.querySelectorAll(".wrong").forEach(cell => cell.classList.remove("wrong"));

  if (mode === "table") {
    const activeTiles = Array.from(document.querySelectorAll(".table-cell"))
      .filter(tile => !tile.classList.contains("correct") && !tile.classList.contains("wrong"));

    const availableMultipliers = activeTiles.map(tile => parseInt(tile.dataset.i));

    tableQueue = availableMultipliers;
    shuffle(tableQueue);

    if (tableQueue.length === 0) {
      falling = false;
      cancelAnimationFrame(animationId);
      endGame();
      return;
    }

    multiplier = tableQueue[0];
    currentFallValue = table * multiplier;
    questionEl.textContent = `Target: ${currentFallValue}`;
  }
  else {
    // 1. Find all physical grid cells that ARE NOT solved yet
    // This ensures that 2x6 and 3x4 are treated as different tasks
    const emptyCells = Array.from(document.querySelectorAll('.grid-cell:not(.correct)'));

    // 2. Check if the grid is physically full
    if (emptyCells.length === 0) {
      falling = false;
      cancelAnimationFrame(animationId);
      endGame("grid-complete");
      return;
    }

    // 3. Pick a random cell from the ones that are actually empty
    const targetCell = emptyCells[Math.floor(Math.random() * emptyCells.length)];

    // 4. Extract the coordinates and the product value from the selected cell
    const r = parseInt(targetCell.dataset.row);
    const c = parseInt(targetCell.dataset.col);
    currentFallValue = r * c;

  }

  // 🟢 APPLY THE FLASH EFFECT
  fallBubble.textContent = currentFallValue;

  fallBubble.classList.remove("target-flash");
  void fallBubble.offsetWidth;
  fallBubble.classList.add("target-flash");

  bubbleY = 0;
  fallBubble.style.top = "0px";
  fallBubble.style.opacity = "1";
  falling = true;

  cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(fallLoop);
}

function fallLoop() {
if (health <= 0) {
      endGame("out");
      return;
    }
  if (!falling) return;

  bubbleY += fallSpeed * 0.4;
  fallBubble.style.top = bubbleY + "px";

  const bottomLimit = fallArea.clientHeight - fallBubble.clientHeight - 10;

  if (bubbleY >= bottomLimit) {
    falling = false;
    health--;
    healthEl.textContent = health;
    playSound("fail");

    // NEW: Trigger the pop animation at the bottom instead of just disappearing
    popFallBubble();
    return;
  }

  animationId = requestAnimationFrame(fallLoop);
}
const settingsTrigger = document.getElementById("settingsTrigger");

if (settingsTrigger) {
  settingsTrigger.onclick = () => {
    playSound("click");
    openSettings();
  };
}


function popFallBubble() {
  if (gameState !== "running" || bubblePending) return;
  falling = false;
  cancelAnimationFrame(animationId);
  bubblePending = true;
  // 🔴 LIFE HAS PRIORITY
  if (health <= 0) {
    endGame("out");
    return;
  }
if (mode === "table" && isTableFinished()) {
  endGame();
  return;
}

  playSound("pop");


  // visual pop effect
  fallBubble.style.transform = "translateX(-50%) scale(1.4)";
  fallBubble.style.opacity = "0";

  // Wait 300ms, then reset and spawn the next one
  spawnTimeout = setTimeout(() => {
    spawnTimeout = null;
    spawnBubble();
  }, 300);
}
removePlayerBtn.onclick = () => {
  playSound("click");

  if (currentPlayer === "Guest") return;

  const nameToRemove = currentPlayer;

  const confirmed = confirm(
    `Are you sure you want to remove "${nameToRemove}"?\nThis will delete all scores.`
  );
  if (!confirmed) return;

  // Remove from leaderboard
  delete leaderboard[nameToRemove];

  // Remove from recent players
  recentPlayers = recentPlayers.filter(p => p.name !== nameToRemove);

  // Persist changes
  localStorage.setItem(
    "mathPopLeaderboard",
    JSON.stringify(leaderboard)
  );
  localStorage.setItem(
    "mathPopRecentPlayers",
    JSON.stringify(recentPlayers)
  );

  // 🟢 IMPORTANT: DO NOT auto-set player
  currentPlayer = "Guest";
  localStorage.setItem("mathPop_Name", "Guest");

  // Update UI only
  settingsPlayerName.value = "";
  syncPlayerUI();
  updateScoreUI();
  updateRemovePlayerButton();

  // 🔒 STAY on settings / welcome
  openSettings();
};


function updateRemovePlayerButton() {
  if (!removePlayerBtn) return;

  if (currentPlayer === "Guest") {
    removePlayerBtn.textContent = "Remove Player";
    removePlayerBtn.disabled = true;
    removePlayerBtn.classList.remove("danger");
    removePlayerBtn.style.opacity = "0.5";
  } else {
    removePlayerBtn.textContent = `Remove Player: ${currentPlayer}`;
    removePlayerBtn.disabled = false;
    removePlayerBtn.classList.add("danger");
    removePlayerBtn.style.opacity = "1";
  }
}

// ─── BOARD BUILDING ───────────────────
function buildTableRow() {
  answersEl.innerHTML = "";
  pressedTiles.clear(); // reset for this table

  const flashcardMode = gameState === "idle" && appState === "ready";

  for (let i = 1; i <= 12; i++) {
    const cellValue = table * i;

    const cell = document.createElement("div");
    cell.className = "table-cell";
    cell.textContent = `${table} × ${i} = ?`;
    cell.dataset.value = cellValue;
    cell.dataset.i = i;

    if (flashcardMode) {
      cell.classList.add("flashcard");
      cell.dataset.front = `${table} × ${i} = ?`;
      cell.dataset.back = String(cellValue);
      cell.tabIndex = 0;
      cell.onclick = () => {
        if (gameState !== "idle" || appState !== "ready") return;
        if (cell.classList.contains("flashcard-revealed")) return;
        cell.classList.add("flashcard-revealed");
        cell.textContent = cell.dataset.back;
        setTimeout(() => {
          cell.classList.remove("flashcard-revealed");
          cell.textContent = cell.dataset.front;
        }, 1000);
      };
      cell.onkeydown = event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          cell.onclick();
        }
      };
      answersEl.appendChild(cell);
      continue;
    }

    cell.onclick = () => {
      if (!falling || gameState !== "running" || cell.classList.contains("correct") || cell.classList.contains("wrong")) return;

      if (Number(cell.dataset.value) === currentFallValue) {
       pressedTiles.add(i);
        cell.textContent = `${table} × ${i} = ${cellValue}`;
        cell.classList.add("correct");
        cell.onclick = null;

        solvedCount++;
        if (currentPlayer !== "Guest") {
            score += 10;
        }
        updateScoreUI();


        popFallBubble();
      } else {
        handleWrong(cell);
      }
    };

    answersEl.appendChild(cell);
  }
}


function buildGrid() {
  gridBoard.innerHTML = "";
  for (let row = 0; row <= 12; row++) {
    for (let col = 0; col <= 12; col++) {
      const cell = document.createElement("div");

      if (row === 0 && col === 0) {
        cell.className = "grid-header corner";
        cell.textContent = "×";
      } else if (row === 0 || col === 0) {
        cell.className = "grid-header";
        cell.textContent = row === 0 ? col : row;
        // Keep row and column labels visible for the player.
        if (row === 0) cell.dataset.col = col;
        if (col === 0) cell.dataset.row = row;
      } else {
        cell.className = "grid-cell";
        cell.dataset.value = row * col;
        cell.dataset.row = row;
        cell.dataset.col = col;

        cell.onclick = () => {
          // Prevent clicking if game isn't running or cell is already filled
          if (!falling || gameState !== "running" || cell.classList.contains("correct") || cell.classList.contains("wrong")) return;

          const value = parseInt(cell.dataset.value);

          if (value === currentFallValue) {
            cell.classList.add("correct");
            // Remove 'wrong' if it was somehow marked before
            cell.classList.remove("wrong");

            // Add to pressedTiles for legacy tracking if needed
            pressedTiles.add(currentFallValue);

            if (currentPlayer !== "Guest") {
                score += 10;
            }
            updateScoreUI();
            popFallBubble();
          } else {
            // This will mark the cell as 'wrong' and reduce health/score
            handleWrong(cell);
            // The next bubble clears the error so this cell can be retried.
          }
        };
      }
      gridBoard.appendChild(cell);
    }
  }
  updateScoreUI();
}

function handleWrong(element) {
  if (!falling || gameState !== "running") return;
  element.classList.add("wrong");
  playSound("wrong");
  screenShake();

  score = Math.max(0, score - 2);
  updateScoreUI();

  health--;
  healthEl.textContent = health;

  failedCount++; // ✅ track mistakes

  if (health <= 0) {
    endGame("out");
    return;
  }

  // ✅ DO NOT push multiplier back into tableQueue
  popFallBubble();
}


// ─── UI CONTROLS ──────────────────────
function prepareMode() {
  stopGameplay();
  gameState = "idle";
  appState = "ready";
  fallArea.classList.add("hidden");
  // Stop background animations
  stopIdleBubbles();
  idleBubblesContainer.classList.add("hidden");

  // Reset internal physics
  clearTimeout(spawnTimeout);
  falling = false;
  cancelAnimationFrame(animationId);

  // UI Cleanup
  emptyHint.classList.add("hidden");
  endScreen.classList.add("hidden");
  startBtn.querySelector("span").textContent = "play_arrow";

  if (mode === "table") {
    gridBoard.classList.add("hidden");
    answersEl.classList.remove("hidden");
    questionEl.classList.remove("hidden");
    questionEl.textContent = `Table ${table}`;
    buildTableRow();
  } else {
    answersEl.classList.add("hidden");
    questionEl.classList.add("hidden");
    gridBoard.classList.remove("hidden");
    buildGrid();
  }

  // Ensure the main controls are visible now that a mode is picked
  syncControlsVisibility();
}



function screenShake() {
  const game = document.querySelector(".main");
  if (game) {
    game.classList.add("shake");
    setTimeout(() => game.classList.remove("shake"), 250);
  }
}

function showNextTablePrompt() {
console.log("🚨 showNextTablePrompt CALLED");

  replayBtn.style.display = "block";
  quitBtn.style.display = "block";
  endScreen.classList.remove("hidden");
}

// ─── UPDATED ENDGAME FUNCTION ──────────
function endGame(reason = "table") {

  gameState = "idle";
  appState = "ready";
  syncStopButton();
  stopGameplay();

  // Ensure player exists
  if (!leaderboard[currentPlayer]) {
    leaderboard[currentPlayer] = 0;
  }

  // Save recent score
  recordRecentPlayer(currentPlayer, score);

  // Update best score
  if (score > leaderboard[currentPlayer]) {
    leaderboard[currentPlayer] = score;
    localStorage.setItem(
      "mathPopLeaderboard",
      JSON.stringify(leaderboard)
    );
  }

  const hasMistakes =
    mode === "table" &&
    document.querySelectorAll(".table-cell.wrong").length > 0;

let titleText = "";
  let allowNext = false;

  if (reason === "out" || health <= 0) {
    titleText = "💔 Out of lives!";
    allowNext = false;
  } else if (mode === "grid" || reason === "grid-complete") {
    titleText = "🎉 Grid Complete!";
    allowNext = false; // 🚫 No "Next" button for grid mode
  } else if (hasMistakes) {
    titleText = "⚠️ Finished with mistakes!\nGet all green to unlock Table " + (table + 1);
    allowNext = false;
  } else {
    titleText = `🎉 Table ${table} complete!`;
    allowNext = true;
  }

  endMessage.textContent =
    `${titleText}\n\n` +
    `👤 Player: ${currentPlayer}\n` +
    `⭐ Score: ${score}\n` +
    `🏆 Best: ${leaderboard[currentPlayer] || 0}`;

  // BUTTON VISIBILITY
  replayBtn.style.display = "block";
  restartBtn.style.display = "block";
  quitBtn.style.display = "block";

  // Only show Next button if it's Table mode, no mistakes, and not at max table
  nextTableBtn.style.display = (allowNext && mode === "table" && table < 12) ? "block" : "none";

  endScreen.classList.remove("hidden");
}





// ─── EVENT LISTENERS ──────────────────
startBtn.onclick = () => {
  if (appState !== "ready" && appState !== "running") return;


  unlockAudio();
  playSound("click");

  if (gameState === "idle") {
    startGame();
  } else if (gameState === "running") {
    pauseGame();
  } else {
    resumeGame();
  }
};


stopBtn.onclick = () => {
  if (gameState !== "running" && gameState !== "paused") return;
  playSound("click");
  stopGameplay();
  if (currentPlayer !== "Guest") {
    updateHighscore();
    recordRecentPlayer(currentPlayer, score);
  }
  resetTableOnly();
  health = 10;
  healthEl.textContent = health;
  currentFallValue = null;
  bubbleY = 0;
  prepareMode();
};

// 🛑 CHANGED: Now just prepares the board, doesn't start
restartBtn.onclick = () => {
  playSound("click");

  const confirmed = confirm(
    "Restart the game?\n\nAll progress and score will be lost."
  );
  if (!confirmed) return;

  endScreen.classList.add("hidden");

  table = 1;
  score = 0;
  health = 10;

  resetTableOnly();
  updateScoreUI();
  healthEl.textContent = health;

  updateActiveTableButton();
  prepareMode();
};




// 🛑 CHANGED: No startGame()
replayBtn.onclick = () => {
  playSound("click");
  endScreen.classList.add("hidden");

  // 🔁 Restore previous playable state
  resetTableOnly();        // clears tiles, mistakes
  health = 10;             // fresh lives
  healthEl.textContent = health;

  updateScoreUI();         // keep existing score
  prepareMode();           // rebuild same table
};



// 🛑 CHANGED: No startGame()
nextTableBtn.onclick = () => {
  playSound("click");
  endScreen.classList.add("hidden");

  // Match the twelve available table buttons.
  if (table < 12) table++;
    resetTableOnly();

  tableQueue = Array.from({ length: 12 }, (_, i) => i + 1);
  shuffle(tableQueue);

  updateActiveTableButton();
  prepareMode();
};

quitBtn.onclick = () => {
  playSound("click");
  endScreen.classList.add("hidden");
  resetSession();
  enterLockedReadyState();
};

// ... (Keep your modeGridBtn and table-btn code below, it is already correct)

modeGridBtn.onclick = () => {
  playSound("click");

  mode = "grid";
  appState = "ready";
  gameState = "idle";

  stopIdleBubbles();
  settingsScreen.classList.add("hidden");

  document.querySelectorAll(".table-btn, .mode-btn")
    .forEach(b => b.classList.remove("active"));
  modeGridBtn.classList.add("active");

  prepareMode();
};


document.querySelectorAll(".table-btn").forEach(btn => {
  btn.onclick = () => {
    playSound("click");

    selectedTable = Number(btn.textContent.trim());
    table = selectedTable;
    mode = "table";

    appState = "ready"; // Force state to ready
    gameState = "idle"; // Ensure we aren't mid-game

    stopIdleBubbles();   // Stop the background bubbles
    settingsScreen.classList.add("hidden"); // Close settings if open

    updateActiveTableButton();
    prepareMode(); // This will now build the table and show it
  };
});


volumeSlider.oninput = () => {
  masterVolume = Number(volumeSlider.value);
  Object.values(sounds).forEach(s => s.volume = masterVolume);

  // OLD: volumeIcon.textContent = masterVolume === 0 ? "🔇" : "🔊";
  volumeIcon.textContent = masterVolume === 0 ? "volume_off" : "volume_up";

  syncSliderFill(volumeSlider);
};

speedSlider.oninput = () => {
  fallSpeed = Number(speedSlider.value);
  syncSliderFill(speedSlider);
};

function updateActiveTableButton() {
  document.querySelectorAll(".table-btn").forEach(btn => {
    const value = Number(btn.textContent.trim());
    btn.classList.toggle("active", mode === "table" && value === table);
  });

  // Grid button
  modeGridBtn.classList.toggle("active", mode === "grid");
}


function openSettings() {
  pauseGame();
  nameJustSaved = false;
  settingsScreen.classList.remove("hidden");

  // 🧠 Title depends on state
  if (settingsTitle) {
    settingsTitle.textContent =
      appState === "welcome" ? "👋 Welcome" : "⚙️ Settings";
  }

  // Fill input with current player (editable)
  settingsPlayerName.value = currentPlayer === "Guest" ? "" : currentPlayer;

  // Clear list
  settingsScoreList.innerHTML = "";

  if (recentPlayers.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No players yet";
    li.style.opacity = "0.6";
    settingsScoreList.appendChild(li);
  } else {
    recentPlayers.forEach((p, i) => {
      const li = document.createElement("li");
      const row = document.createElement("div");
      row.className = "player-row";
      const name = document.createElement("div");
      name.className = "player-name";
      name.textContent = `🏆 ${i + 1}. ${p.name}`;
      const points = document.createElement("div");
      points.className = "player-score";
      points.textContent = `⭐ ${p.score}`;
      row.appendChild(name);
      row.appendChild(points);
      li.appendChild(row);

      // ✅ TAP = SELECT ONLY (no apply)
  li.onclick = () => {
    playSound("click");

    // 🔁 SECOND CLICK → close settings only
    if (nameJustSaved && currentPlayer === p.name) {
      settingsScreen.classList.add("hidden");
      nameJustSaved = false;
      return;
    }

    // 🟢 FIRST CLICK → set name only
    setActivePlayer(p.name);

    // fill input
    settingsPlayerName.value = p.name;

    // visual highlight
    document
      .querySelectorAll(".score-list li")
      .forEach(el => el.classList.remove("active"));
    li.classList.add("active");

    nameJustSaved = true;
  };



      /* Highlight active player
      if (p.name === currentPlayer) {
        li.style.fontWeight = "bold";
        li.style.color = "#22c55e";
      }*/

      settingsScoreList.appendChild(li);
    });
  }

  updateRemovePlayerButton();
}

// Editing the input does not switch players until Set Name is pressed.
settingsPlayerName.oninput = () => {
  nameJustSaved = false;
  setPlayerNameBtn.classList.remove("success");
};

closeSettingsBtn.onclick = () => {
  playSound("click");
  enterLockedReadyState();
};



function recordRecentPlayer(name, score) {
console.log("recordRecentPlayer called", name, score);
  // remove existing entry for same player
  recentPlayers = recentPlayers.filter(p => p.name !== name);

  // add to front
  recentPlayers.unshift({
    name,
    score
  });

  // keep only last 5
  recentPlayers = recentPlayers.slice(0, 5);

  localStorage.setItem(
    "mathPopRecentPlayers",
    JSON.stringify(recentPlayers)
  );
}


  // turn green
setPlayerNameBtn.onclick = () => {
  playSound("click");

  // 🔁 SECOND CLICK → just close settings
  if (nameJustSaved) {
    settingsScreen.classList.add("hidden");
    nameJustSaved = false;
    return;
  }

  // 🟢 FIRST CLICK → set name only
  const name = settingsPlayerName.value.trim() || "Guest";
  setActivePlayer(name);

  // visual feedback
  setPlayerNameBtn.classList.add("success");
  nameJustSaved = true;

  setTimeout(() => {
    setPlayerNameBtn.classList.remove("success");
  }, 600);
};





function addNewPlayer(name) {
  // Do nothing if already current player
  if (currentPlayer === name) return;

 setCurrentPlayer(name);

  // Initialize leaderboard score if missing
  if (!leaderboard[name]) {
    leaderboard[name] = 0;
    localStorage.setItem(
      "mathPopLeaderboard",
      JSON.stringify(leaderboard)
    );
  }

  // Add to recent players with 0 score
  recentPlayers = recentPlayers.filter(p => p.name !== name);
  recentPlayers.unshift({
    name,
    score: leaderboard[name]
  });

  recentPlayers = recentPlayers.slice(0, 5);

  localStorage.setItem(
    "mathPopRecentPlayers",
    JSON.stringify(recentPlayers)
  );
}
function renderTop5Leaderboard() {
  settingsScoreList.innerHTML = "";

  const top5 = Object.entries(leaderboard)
    .sort((a, b) => b[1] - a[1]) // highest score first
    .slice(0, 5);

  if (top5.length === 0) {
    settingsScoreList.innerHTML = "<li>No scores yet</li>";
    return;
  }

  top5.forEach(([name, score], index) => {
    const li = document.createElement("li");
    li.textContent = `🏆 ${index + 1}. ${name} — ⭐ ${score}`;
    settingsScoreList.appendChild(li);
  });
}
function resetGameState() {
  // 1. Clear intervals and timeouts
  clearTimeout(spawnTimeout);
  cancelAnimationFrame(animationId);
  pressedTiles.clear();


  // 2. Reset counters
  health = 10;
  resetSession()
  solvedCount = 0;
  failedCount = 0;
  falling = false;
  bubbleY = 0;

  // 3. Update UI
  updateScoreUI();

  healthEl.textContent = health;
  fallArea.classList.add("hidden");

  // 4. Reset the board based on current mode
  prepareMode();
}
function isTableFinished() {
  return solvedCount === 12;
}
function resetTableOnly() {
  solvedCount = 0;
  failedCount = 0;
  pressedTiles.clear();
}
function resetSession() {
  score = 0;              // ✅ RESET TOTAL SCORE
  solvedCount = 0;
  failedCount = 0;
  health = 10;

  updateScoreUI();
  healthEl.textContent = health;

  pressedTiles.clear();
}

function updateScoreUI() {
  if (currentPlayer === "Guest") {
    scoreEl.textContent = "—"; // 🟢 Hide score for guests
    score = 0; // 🟢 Ensure guest score stays at zero
  } else {
    scoreEl.textContent = score; // 🟢 Show score for registered players
  }
}
function hasWrongTiles() {
  return document.querySelectorAll(".table-cell.wrong").length > 0;
}

function exitWelcomeIfNeeded() {
  if (appState === "welcome") {
    appState = "ready";
    stopIdleBubbles();
    syncControlsVisibility(); // ✅ SHOW CONTROLS
  }
}



function enterLockedReadyState() {
  stopGameplay();
  endScreen.classList.add("hidden");
  selectedTable = null;
  document.querySelectorAll(".table-btn, .mode-btn")
    .forEach(button => button.classList.remove("active"));
  appState = "ready"; // 🔓 allows table/grid
  gameState = "idle";

  falling = false;
  cancelAnimationFrame(animationId);
  clearTimeout(spawnTimeout);

  // Hide settings
  settingsScreen.classList.add("hidden");

  // Show bubble background
  startIdleBubbles();

  // Hide game elements
  fallArea.classList.add("hidden");

  // Show prompt
  emptyHint.classList.remove("hidden");

  answersEl.classList.add("hidden");
  gridBoard.classList.add("hidden");
  questionEl.textContent = "";

  // Start button stays inactive visually
  startBtn.querySelector("span").textContent = "play_arrow";
}



// 🔁 initial sync on load
syncPlayerUI();
appState = "welcome";
openSettings();
startIdleBubbles();