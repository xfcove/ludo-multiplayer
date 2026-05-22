// public/game.js
const socket = io();
const roomId = window.location.pathname.split("/")[1];

let playerIndex = null;
let currentDiceValue = null;
let localGameState = null;

const waitingScreen = document.getElementById("waitingScreen");
const gameDashboard = document.getElementById("gameDashboard");
const statusText = document.getElementById("statusText");
const rollBtn = document.getElementById("rollBtn");
const diceDisplay = document.getElementById("diceDisplay");
const boardElement = document.getElementById("board");

// Generate map layout array positions for a basic 2-player grid loop track
const trackCoordinates = [
  { r: 1, c: 1, type: "home-0" }, // Player 0 Start
  { r: 1, c: 2 },
  { r: 1, c: 3 },
  { r: 1, c: 4 },
  { r: 1, c: 5 },
  { r: 1, c: 6 },
  { r: 2, c: 6 },
  { r: 3, c: 6 },
  { r: 4, c: 6 },
  { r: 5, c: 6 },
  { r: 6, c: 6 },
  { r: 6, c: 5 },
  { r: 6, c: 4 },
  { r: 6, c: 3 },
  { r: 6, c: 2 },
  { r: 6, c: 1 }, // Player 1 Start
  { r: 5, c: 1 },
  { r: 4, c: 1 },
  { r: 3, c: 1 },
  { r: 2, c: 1 },
  { r: 2, c: 2 },
  { r: 2, c: 3 },
  { r: 2, c: 4 },
  { r: 2, c: 5 },
  { r: 5, c: 5 },
  { r: 5, c: 4 },
  { r: 5, c: 3 },
  { r: 5, c: 2 },
  { r: 3, c: 2, type: "home-1" }, // Goal End Zones
  { r: 3, c: 3, type: "goal" },
];

// Structural initialization initialization of DOM cells grid layouts mapping
function initializeBoardLayout() {
  boardElement.innerHTML = "";
  // Generate base tracking structures
  trackCoordinates.forEach((coord, index) => {
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.style.gridRowStart = coord.r;
    cell.style.gridColumnStart = coord.c;
    cell.setAttribute("data-index", index);

    if (coord.type) {
      cell.classList.add(coord.type);
    }
    boardElement.appendChild(cell);
  });

  // Create graphical pieces tokens elements profiles dynamically
  const p0 = document.createElement("div");
  p0.className = "piece p0";
  p0.id = "piece-player0";
  boardElement.appendChild(p0);

  const p1 = document.createElement("div");
  p1.className = "piece p1";
  p1.id = "piece-player1";
  boardElement.appendChild(p1);
}

// Request inclusion connection registration packet transmission
socket.emit("join-room", roomId);

socket.on("player-assignment", (index) => {
  playerIndex = index;
  initializeBoardLayout();
});

socket.on("waiting-for-opponent", () => {
  waitingScreen.style.display = "block";
  gameDashboard.style.display = "none";
});

socket.on("game-start", (gameState) => {
  waitingScreen.style.display = "none";
  gameDashboard.style.display = "flex";
  updateDashboardUI(gameState);
});

socket.on("dice-rolled", ({ diceValue, turn }) => {
  diceDisplay.innerText = diceValue;
  currentDiceValue = diceValue;

  if (turn === playerIndex) {
    statusText.innerText = `You rolled a ${diceValue}! Moving piece...`;
    // Enforce auto movement directly to avoid unnecessary click configurations
    setTimeout(() => {
      socket.emit("move-piece", { roomId, playerIdx: playerIndex, diceValue });
    }, 1200);
  } else {
    statusText.innerText = `Opponent rolled a ${diceValue}.`;
  }
});

socket.on("state-updated", (gameState) => {
  currentDiceValue = null;
  updateDashboardUI(gameState);
});

socket.on("game-over", ({ winner, gameState }) => {
  updatePiecePositions(gameState.positions);
  rollBtn.disabled = true;
  statusText.innerText =
    winner === playerIndex
      ? "Victory! You reached Home!"
      : "Defeat! Opponent won.";
  alert(winner === playerIndex ? "You Win!" : "Game Over! Opponent Won.");
});

socket.on("opponent-disconnected", () => {
  statusText.style.background = "#d32f2f";
  statusText.innerText = "Opponent left the match. Refresh to lobby.";
  rollBtn.disabled = true;
});

socket.on("error", (msg) => {
  alert(msg);
  window.location.href = "/";
});

function updateDashboardUI(gameState) {
  localGameState = gameState;
  updatePiecePositions(gameState.positions);

  if (gameState.turn === playerIndex) {
    statusText.innerText = "Your Turn! Roll the dice.";
    rollBtn.disabled = false;
  } else {
    statusText.innerText = "Opponent's Turn. Waiting...";
    rollBtn.disabled = true;
  }
}

function updatePiecePositions(positions) {
  // Map piece positions on the grid board tracking matrix structure
  ["player0", "player1"].forEach((playerKey, idx) => {
    const positionIndex = positions[playerKey];
    const coord = trackCoordinates[positionIndex] || trackCoordinates[0];
    const pieceElement = document.getElementById(`piece-${playerKey}`);

    if (pieceElement) {
      pieceElement.style.gridRowStart = coord.r;
      pieceElement.style.gridColumnStart = coord.c;
    }
  });
}

rollBtn.addEventListener("click", () => {
  rollBtn.disabled = true;
  socket.emit("roll-dice", { roomId, playerIdx: playerIndex });
});
