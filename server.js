// server.js
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
});

const PORT = process.env.PORT || 3000;

// Serve static frontend files
app.use(express.static(path.join(__dirname, "public")));

// In-memory database for active game rooms
const rooms = {};

// Root route serves the landing page
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Wildcard route to handle unique room URLs
app.get("/:roomId", (req, res) => {
  const { roomId } = req.params;
  if (rooms[roomId]) {
    res.sendFile(path.join(__dirname, "public", "game.html"));
  } else {
    res.redirect("/");
  }
});

// Real-time communication gateway
io.on("connection", (socket) => {
  /* 
       Triggered when a user clicks 'Create Room' on the landing page.
       Generates a cryptographically secure 8-character unique room ID.
    */
  socket.on("create-room", () => {
    const roomId = crypto.randomBytes(4).toString("hex");
    rooms[roomId] = {
      players: [],
      gameState: {
        turn: 0, // Index of the player whose turn it is
        positions: { player0: 0, player1: 0 }, // Tracks board square indexes
        status: "waiting", // waiting, active, or finished
      },
    };
    socket.emit("room-created", roomId);
  });

  /* 
       Triggered when a player connects to a specific room URL.
       Manages player slots (Max 2) and initializes the board state when full.
    */
  socket.on("join-room", (roomId) => {
    if (!rooms[roomId]) {
      socket.emit("error", "Room does not exist.");
      return;
    }

    const room = rooms[roomId];
    if (room.players.length >= 2) {
      socket.emit("error", "Room is full.");
      return;
    }

    // Assign player index based on current room occupancy
    const playerIdx = room.players.length;
    room.players.push(socket.id);
    socket.join(roomId);

    socket.emit("player-assignment", playerIdx);

    // If both players are connected, transition the room to active status
    if (room.players.length === 2) {
      room.gameState.status = "active";
      io.to(roomId).emit("game-start", room.gameState);
    } else {
      io.to(roomId).emit("waiting-for-opponent");
    }
  });

  /* 
       Handles dice roll events and broadcasts the value to both clients.
    */
  socket.on("roll-dice", ({ roomId, playerIdx }) => {
    const room = rooms[roomId];
    if (
      !room ||
      room.gameState.status !== "active" ||
      room.gameState.turn !== playerIdx
    )
      return;

    const diceValue = Math.floor(Math.random() * 6) + 1;
    io.to(roomId).emit("dice-rolled", { diceValue, turn: playerIdx });
  });

  /* 
       Updates piece positions on the track and toggles active player turns.
    */
  socket.on("move-piece", ({ roomId, playerIdx, diceValue }) => {
    const room = rooms[roomId];
    if (
      !room ||
      room.gameState.status !== "active" ||
      room.gameState.turn !== playerIdx
    )
      return;

    const playerKey = `player${playerIdx}`;
    let currentPos = room.gameState.positions[playerKey];

    // Simulating a simple linear Ludo track of 30 squares to home
    if (currentPos + diceValue <= 30) {
      room.gameState.positions[playerKey] += diceValue;
    }

    // Check for a winning condition (reaching exactly square 30)
    if (room.gameState.positions[playerKey] === 30) {
      room.gameState.status = "finished";
      io.to(roomId).emit("game-over", {
        winner: playerIdx,
        gameState: room.gameState,
      });
      delete rooms[roomId]; // Clear memory room after completion
      return;
    }

    // Switch turns (0 to 1, or 1 to 0)
    room.gameState.turn = room.gameState.turn === 0 ? 1 : 0;
    io.to(roomId).emit("state-updated", room.gameState);
  });

  /* 
       Cleans up data structures if a player disconnects mid-game.
    */
  socket.on("disconnecting", () => {
    for (const roomId of socket.rooms) {
      if (rooms[roomId]) {
        rooms[roomId].players = rooms[roomId].players.filter(
          (id) => id !== socket.id,
        );
        if (rooms[roomId].players.length === 0) {
          delete rooms[roomId];
        } else {
          io.to(roomId).emit("opponent-disconnected");
        }
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`Ludo server is active on port ${PORT}`);
});
