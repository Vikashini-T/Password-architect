/* =========================================================================
 * Password Architect (G0461) - Initial Playable Foundation
 * Separated into:
 *   1. PasswordValidator  (pure validation logic, no canvas/rendering)
 *   2. GameStateManager   (score, state machine, duplicate prevention)
 *   3. CyberCanvasRenderer (HTML5 Canvas 2D loop with requestAnimationFrame)
 *   4. AppController      (DOM wiring connecting validator, state & canvas)
 * ========================================================================= */

// -------------------------------------------------------------------------
// 1. Dynamic Password Validation & Rule Generation (Separate from Rendering)
// -------------------------------------------------------------------------
const DifficultyManager = {
  levelTwoSequence: ["easy", "medium", "hard"],
  stages: {
    easy: {
      id: "easy", label: "EASY", obstacleCount: 2, timerSeconds: 60,
      placement: "edge-lanes",
      speeds: { horizontal: 78, vertical: 62, secondary: 0, orbit: 0 },
      rules: [["minLength", 8], ["uppercase"], ["lowercase"], ["number"], ["special"]],
    },
    medium: {
      id: "medium", label: "MEDIUM", obstacleCount: 3, timerSeconds: 60,
      placement: "barrier-lanes",
      speeds: { horizontal: 124, vertical: 96, secondary: 92, orbit: 0 },
      rules: [["minLength", 10], ["uppercase", 2], ["lowercase"], ["number", 2], ["special"]],
    },
    hard: {
      id: "hard", label: "HARD", obstacleCount: 4, timerSeconds: 60,
      placement: "hazard-lanes",
      speeds: { horizontal: 174, vertical: 138, secondary: 132, orbit: 1.45 },
      rules: [["minLength", 12], ["uppercase", 2], ["lowercase", 2], ["number", 2], ["special", 2]],
    },
  },

  forProgress(level, challengeNumber) {
    if (level !== 2) return this.stages.easy;
    const index = Math.max(0, Math.min(this.levelTwoSequence.length - 1, challengeNumber - 1));
    return this.stages[this.levelTwoSequence[index]];
  },
};

const PasswordValidator = {
  createRule(type, param = null) {
    switch (type) {
      case "minLength": {
        const min = param || 6;
        return {
          id: "minLength",
          label: `Minimum ${min} characters`,
          shortLabel: `minimum ${min} characters`,
          test: (password) => password.length >= min,
        };
      }
      case "uppercase":
        {
        const count = Number(param) || 1;
        return {
          id: "uppercase",
          label: `Include ${count} uppercase letter${count > 1 ? "s" : ""}`,
          shortLabel: `include ${count} uppercase letter${count > 1 ? "s" : ""}`,
          test: (password) => (password.match(/[A-Z]/g) || []).length >= count,
        };
        }
      case "lowercase":
        {
        const count = Number(param) || 1;
        return {
          id: "lowercase",
          label: `Include ${count} lowercase letter${count > 1 ? "s" : ""}`,
          shortLabel: `include ${count} lowercase letter${count > 1 ? "s" : ""}`,
          test: (password) => (password.match(/[a-z]/g) || []).length >= count,
        };
        }
      case "number":
        {
        const count = Number(param) || 1;
        return {
          id: "number",
          label: `Include ${count} number${count > 1 ? "s" : ""}`,
          shortLabel: `include ${count} number${count > 1 ? "s" : ""}`,
          test: (password) => (password.match(/[0-9]/g) || []).length >= count,
        };
        }
      case "special":
        {
        const count = Number(param) || 1;
        return {
          id: "special",
          label: `Include ${count} symbol${count > 1 ? "s" : ""} (! @ # $ % & *)`,
          shortLabel: `include ${count} symbol${count > 1 ? "s" : ""}`,
          test: (password) => (password.match(/[^A-Za-z0-9]/g) || []).length >= count,
        };
        }
      default:
        return null;
    }
  },

  presets: [
    {
      name: "CHALLENGE A",
      rules: [
        ["minLength", 6],
        ["uppercase"],
        ["number"],
      ],
    },
    {
      name: "CHALLENGE B",
      rules: [
        ["minLength", 8],
        ["uppercase"],
        ["lowercase"],
      ],
    },
    {
      name: "CHALLENGE C",
      rules: [
        ["minLength", 8],
        ["uppercase"],
        ["number"],
        ["special"],
      ],
    },
  ],

  generateRequirements(challengeNumber = 1) {
    if (challengeNumber <= this.presets.length) {
      const preset = this.presets[challengeNumber - 1];
      return {
        name: preset.name,
        rules: preset.rules.map(([type, param]) => this.createRule(type, param)),
      };
    }

    const advancedIndex = challengeNumber - this.presets.length - 1;
    if (advancedIndex >= 0 && advancedIndex < DifficultyManager.levelTwoSequence.length) {
      const stage = DifficultyManager.stages[DifficultyManager.levelTwoSequence[advancedIndex]];
      return {
        name: `FIREWALL CHALLENGE ${advancedIndex + 1}`,
        difficulty: stage.id,
        rules: stage.rules.map(([type, param]) => this.createRule(type, param)),
      };
    }

    // Dynamic combination for subsequent challenges
    const minLen = challengeNumber % 2 === 0 ? 8 : 10;
    const pool = ["uppercase", "lowercase", "number", "special"];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const count = Math.min(pool.length, 3 + (challengeNumber % 2));
    const selected = pool.slice(0, count);

    return {
      name: `CHALLENGE ${challengeNumber}`,
      rules: [
        this.createRule("minLength", minLen),
        ...selected.map((type) => this.createRule(type)),
      ],
    };
  },

  evaluate(password, activeRules = []) {
    const results = {};
    const missing = [];
    let passedCount = 0;

    for (const req of activeRules) {
      const satisfied = req.test(password);
      results[req.id] = satisfied;
      if (satisfied) {
        passedCount += 1;
      } else {
        missing.push(req.shortLabel);
      }
    }

    const total = activeRules.length;
    const isValid = total > 0 && passedCount === total;
    const strengthPercent = total > 0 ? Math.round((passedCount / total) * 100) : 0;

    // Calculate strength category based on active requirements + character characteristics
    let charScore = 0;
    if (password.length >= 6) charScore += 1;
    if (password.length >= 10) charScore += 1;
    if (/[A-Z]/.test(password)) charScore += 1;
    if (/[a-z]/.test(password)) charScore += 1;
    if (/[0-9]/.test(password)) charScore += 1;
    if (/[^A-Za-z0-9]/.test(password)) charScore += 1;

    let strengthCategory = "Weak";
    if (!password) {
      strengthCategory = "Weak";
    } else if (isValid && charScore >= 5) {
      strengthCategory = "Very Strong";
    } else if (isValid || (strengthPercent >= 75 && charScore >= 4)) {
      strengthCategory = "Strong";
    } else if (strengthPercent >= 50 || charScore >= 3) {
      strengthCategory = "Medium";
    }

    return {
      isValid,
      results,
      missing,
      passedCount,
      total,
      strengthPercent,
      strengthCategory,
    };
  },

  formatErrorMessage(missingLabels) {
    if (missingLabels.length === 0) return "";
    return `Password Rejected. Missing: ${missingLabels.join(", ")}.`;
  },
};

// -------------------------------------------------------------------------
// 2. Game State & Scoring Manager
// -------------------------------------------------------------------------
const GameStateManager = {
  BASE_POINTS: 100,
  BONUS_POINTS: 50,
  COLLECT_POINTS: 10,
  CHALLENGE_BONUS: 50,
  LEVEL_BONUS: 100,
  MAX_LIVES: 3,
  LEVEL_CONFIG: {
    1: { firstChallenge: 1, challengeCount: 3 },
    2: { firstChallenge: 4, challengeCount: 3 },
  },

  state: "initial", // "initial" | "playing" | "success" | "failure"
  screenState: "MENU",
  score: 0,
  totalScore: 0,
  challengeBonus: 0,
  levelCompletionBonus: 0,
  challengeNumber: 1,
  currentLevel: 1,
  currentRound: 1,
  lives: 3,
  unlockedLevel: 1,
  replayingLevel: false,
  currentChallenge: null,
  submittedPasswords: new Set(),
  awardedObjectives: new Set(),
  completedChallenges: new Set(),
  levelRunChallenges: new Set(),
  completedLevels: new Set(),

  award(points, objectiveId, kind = "other") {
    if (this.awardedObjectives.has(objectiveId)) return 0;
    this.awardedObjectives.add(objectiveId);
    this.score += points;
    this.totalScore = this.score;
    if (kind === "challenge") this.challengeBonus += points;
    if (kind === "level") this.levelCompletionBonus += points;
    return points;
  },

  collectCharacter(character, currentPassword) {
    const activeTypes = new Set(this.currentChallenge.rules.map((rule) => rule.id));
    const category = /[A-Z]/.test(character) ? "uppercase"
      : /[a-z]/.test(character) ? "lowercase"
        : /[0-9]/.test(character) ? "number" : "special";
    const minRule = this.currentChallenge.rules.find((rule) => rule.id === "minLength");
    const minRequired = minRule ? Number(minRule.label.match(/[0-9]+/)?.[0] || 0) : 0;
    const eligible = (activeTypes.has(category) && !this.currentChallenge.rules.find((rule) => rule.id === category)?.test(currentPassword))
      || currentPassword.length < minRequired;
    return eligible ? this.award(this.COLLECT_POINTS, `collect:${this.challengeNumber}:${currentPassword.length}`, "collection") : 0;
  },

  initChallenge() {
    this.currentChallenge = PasswordValidator.generateRequirements(this.challengeNumber);
    return this.currentChallenge;
  },

  startGame() {
    this.state = "playing";
    if (!this.currentChallenge) this.initChallenge();
  },

  beginLevel(level, { replay = false } = {}) {
    const config = this.LEVEL_CONFIG[level];
    if (!config || level > this.unlockedLevel) return false;
    this.currentLevel = level;
    this.currentRound = 1;
    this.lives = this.MAX_LIVES;
    this.replayingLevel = replay;
    this.challengeNumber = config.firstChallenge;
    this.levelRunChallenges.clear();
    this.currentChallenge = PasswordValidator.generateRequirements(this.challengeNumber);
    this.state = "initial";
    return true;
  },

  getCompletedChallengeCount(level = this.currentLevel) {
    const config = this.LEVEL_CONFIG[level];
    if (!config) return 0;
    let completed = 0;
    for (let challenge = config.firstChallenge; challenge < config.firstChallenge + config.challengeCount; challenge += 1) {
      if (this.completedChallenges.has(challenge)) completed += 1;
    }
    return completed;
  },

  getLevelRunChallengeCount() {
    return this.levelRunChallenges.size;
  },

  loseLife() {
    if (this.currentLevel !== 2 || this.lives <= 0) return this.lives;
    this.lives -= 1;
    return this.lives;
  },

  advanceChallenge() {
    this.challengeNumber += 1;
    return this.initChallenge();
  },

  submitPassword(rawPassword) {
    const password = rawPassword;
    const activeRules = this.currentChallenge ? this.currentChallenge.rules : [];
    const evaluation = PasswordValidator.evaluate(password, activeRules);

    if (!password) {
      this.state = "failure";
      return {
        status: "empty",
        pointsAwarded: 0,
        evaluation,
        message: "Please enter a password before submitting.",
      };
    }

    if (!evaluation.isValid) {
      this.state = "failure";
      return {
        status: "invalid",
        pointsAwarded: 0,
        evaluation,
        message: PasswordValidator.formatErrorMessage(evaluation.missing),
      };
    }

    const repeatedPassword = this.submittedPasswords.has(password);
    if (repeatedPassword && !this.replayingLevel) {
      this.state = "failure";
      return {
        status: "duplicate",
        pointsAwarded: 0,
        evaluation,
        message:
          "You already submitted this password! Construct a new unique password to earn more points.",
      };
    }

    // Valid unique password: 100 base + 50 bonus for satisfying all requirements
    if (!repeatedPassword) this.submittedPasswords.add(password);
    const completedChallenge = this.challengeNumber;
    const config = this.LEVEL_CONFIG[this.currentLevel];
    const previousDifficulty = DifficultyManager.forProgress(this.currentLevel, this.currentRound);
    this.completedChallenges.add(completedChallenge);
    this.levelRunChallenges.add(completedChallenge);
    const levelCompleted = Boolean(config
      && completedChallenge === config.firstChallenge + config.challengeCount - 1
      && this.getLevelRunChallengeCount() >= config.challengeCount);
    const pointsAwarded = (repeatedPassword ? 0 : this.award(this.BASE_POINTS, `password:${password}`, "submission"))
      + this.award(this.BONUS_POINTS, `requirements:${this.challengeNumber}`, "requirements")
      + this.award(this.CHALLENGE_BONUS, `challenge:${this.challengeNumber}`, "challenge");
    const levelPoints = levelCompleted
      ? this.award(this.LEVEL_BONUS, `level:${this.currentLevel}`, "level")
      : 0;
    const totalAwarded = pointsAwarded + levelPoints;
    this.state = "success";
    this.currentRound += 1;
    let nextChallenge = null;
    if (levelCompleted) {
      this.completedLevels.add(this.currentLevel);
      this.unlockedLevel = Math.max(this.unlockedLevel, this.currentLevel + 1);
    } else {
      nextChallenge = this.advanceChallenge();
    }
    const nextDifficulty = DifficultyManager.forProgress(this.currentLevel, levelCompleted ? this.currentRound - 1 : this.currentRound);
    const difficultyChanged = !levelCompleted && nextDifficulty.id !== previousDifficulty.id;

    return {
      status: "success",
      pointsAwarded: totalAwarded,
      levelCompleted,
      completedChallenge,
      completedChallengeCount: this.getCompletedChallengeCount(this.currentLevel),
      levelNumber: this.currentLevel,
      difficultyChanged,
      nextDifficulty,
      evaluation,
      nextChallenge,
      message: levelCompleted
        ? `Level ${this.currentLevel} completed! +${totalAwarded} pts.`
        : `Password Accepted! +${totalAwarded} pts${repeatedPassword ? " (previous password, no repeat reward)" : ""}. Next objective: ${nextChallenge.name}!`,
    };
  },

  reset() {
    this.state = "initial";
    this.screenState = "MENU";
    this.score = 0;
    this.totalScore = 0;
    this.challengeBonus = 0;
    this.levelCompletionBonus = 0;
    this.challengeNumber = 1;
    this.currentLevel = 1;
    this.currentRound = 1;
    this.lives = this.MAX_LIVES;
    this.unlockedLevel = 1;
    this.replayingLevel = false;
    this.submittedPasswords.clear();
    this.awardedObjectives.clear();
    this.completedChallenges.clear();
    this.levelRunChallenges.clear();
    this.completedLevels.clear();
    this.initChallenge();
  },
};

// -------------------------------------------------------------------------
// 3. Player & Collectible Entities (Reusable Canvas Classes)
// -------------------------------------------------------------------------
class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.speed = 290; // pixels per second
    this.radius = 22;
    this.state = "idle"; // "idle" | "moving"
    this.facing = 0;
    this.tilt = 0;
    this.animTime = 0;
    this.invulnerableUntil = 0;
  }

  setPosition(x, y) {
    this.x = x;
    this.y = y;
  }

  update(dt, input, bounds) {
    this.animTime += dt;

    let dx = 0;
    let dy = 0;
    if (input) {
      if (input.left) dx -= 1;
      if (input.right) dx += 1;
      if (input.up) dy -= 1;
      if (input.down) dy += 1;
    }

    // Normalize diagonal movement for consistent speed
    if (dx !== 0 && dy !== 0) {
      const invLen = 1 / Math.SQRT2;
      dx *= invLen;
      dy *= invLen;
    }

    const targetVx = dx * this.speed;
    const targetVy = dy * this.speed;

    // Smooth responsive velocity interpolation
    const smoothing = Math.min(1, dt * 16);
    this.vx += (targetVx - this.vx) * smoothing;
    this.vy += (targetVy - this.vy) * smoothing;

    if (Math.abs(this.vx) < 1) this.vx = 0;
    if (Math.abs(this.vy) < 1) this.vy = 0;

    const currentSpeed = Math.hypot(this.vx, this.vy);
    this.state = currentSpeed > 5 ? "moving" : "idle";

    if (this.state === "moving") {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.facing = Math.atan2(this.vy, this.vx);
      const targetTilt = (this.vx / this.speed) * 0.16;
      this.tilt += (targetTilt - this.tilt) * Math.min(1, dt * 12);
    } else {
      this.tilt *= Math.max(0, 1 - dt * 10);
    }

    // Clamp player strictly inside the Canvas boundaries
    if (bounds) {
      const pad = this.radius + 8;
      this.x = Math.max(pad, Math.min(bounds.width - pad, this.x));
      this.y = Math.max(pad, Math.min(bounds.height - pad, this.y));
    }
  }

  draw(ctx, time = 0) {
    const bob =
      this.state === "idle"
        ? Math.sin(this.animTime * 3.2) * 3.5
        : Math.sin(this.animTime * 14) * 1.6;
    const glowPulse = 0.65 + Math.sin(this.animTime * 4) * 0.2;
    const isMoving = this.state === "moving";
    const isInvulnerable = time < this.invulnerableUntil;

    ctx.save();
    if (isInvulnerable && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.38;
    ctx.translate(this.x, this.y + bob);
    ctx.rotate(this.tilt);

    // Outer visibility aura ring (brighter when moving)
    ctx.strokeStyle = isInvulnerable ? "rgba(255, 232, 122, 0.95)" : isMoving
      ? "rgba(44, 255, 154, 0.58)"
      : `rgba(0, 229, 255, ${(0.38 * glowPulse).toFixed(2)})`;
    ctx.lineWidth = isMoving ? 2.5 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius + (isMoving ? 13 : 10), 0, Math.PI * 2);
    ctx.stroke();

    // Moving thruster flare
    if (isMoving) {
      ctx.fillStyle = "rgba(180, 76, 255, 0.85)";
      ctx.beginPath();
      ctx.moveTo(-9, 16);
      ctx.lineTo(0, 32 + Math.sin(this.animTime * 30) * 5);
      ctx.lineTo(9, 16);
      ctx.closePath();
      ctx.fill();
    } else {
      // Subtle idle hover glow underneath
      const hoverGrad = ctx.createRadialGradient(0, 22, 2, 0, 22, 18);
      hoverGrad.addColorStop(0, "rgba(0, 229, 255, 0.45)");
      hoverGrad.addColorStop(1, "rgba(0, 229, 255, 0)");
      ctx.fillStyle = hoverGrad;
      ctx.beginPath();
      ctx.arc(0, 22, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Armored hexagonal chassis
    ctx.fillStyle = "#0e1a3a";
    ctx.strokeStyle = isInvulnerable ? "#ffe87a" : isMoving ? "#2cff9a" : "#00e5ff";
    ctx.lineWidth = 2.5;
    ctx.shadowColor = isInvulnerable ? "#ffe87a" : isMoving ? "#2cff9a" : "#00e5ff";
    ctx.shadowBlur = isInvulnerable ? 24 : isMoving ? 18 : 8;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI / 3) * i - Math.PI / 2;
      const px = Math.cos(angle) * this.radius;
      const py = Math.sin(angle) * this.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner shoulder accent
    ctx.fillStyle = "#182854";
    ctx.beginPath();
    ctx.arc(0, -1, 13, 0, Math.PI * 2);
    ctx.fill();

    // Cyber visor helmet
    ctx.fillStyle = "#040814";
    ctx.strokeStyle = "#b44cff";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-11, -8, 22, 11, 5);
    ctx.fill();
    ctx.stroke();

    // Glowing neon eye slit shifting subtly in movement direction
    const eyeShiftX = isMoving ? Math.cos(this.facing) * 2.5 : 0;
    const eyeShiftY = isMoving ? Math.sin(this.facing) * 1.2 : 0;
    ctx.fillStyle = isMoving ? "#2cff9a" : "#00e5ff";
    ctx.shadowColor = isMoving ? "#2cff9a" : "#00e5ff";
    ctx.shadowBlur = 10;
    ctx.fillRect(-7 + eyeShiftX, -4 + eyeShiftY, 14, 3);
    ctx.shadowBlur = 0;

    // Small shoulder antennae / status nodes
    ctx.fillStyle = isMoving ? "#00e5ff" : "#2cff9a";
    ctx.beginPath();
    ctx.arc(-16, -9, 2.5, 0, Math.PI * 2);
    ctx.arc(16, -9, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

class Collectible {
  static STYLES = {
    uppercase: {
      color: "#00e5ff",
      glow: "rgba(0, 229, 255, 0.35)",
      bg: "rgba(0, 36, 56, 0.85)",
      shape: "hex",
    },
    lowercase: {
      color: "#2cff9a",
      glow: "rgba(44, 255, 154, 0.32)",
      bg: "rgba(6, 38, 28, 0.85)",
      shape: "circle",
    },
    number: {
      color: "#ff9f43",
      glow: "rgba(255, 159, 67, 0.35)",
      bg: "rgba(46, 26, 8, 0.85)",
      shape: "square",
    },
    special: {
      color: "#b44cff",
      glow: "rgba(180, 76, 255, 0.38)",
      bg: "rgba(34, 12, 52, 0.85)",
      shape: "diamond",
    },
  };

  constructor(value, category, x, y) {
    this.value = value;
    this.category = category; // "uppercase" | "lowercase" | "number" | "special"
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
    this.radius = 18;
    this.phase = Math.random() * Math.PI * 2;
    this.collected = false;
  }

  setBasePosition(x, y) {
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
  }

  update(time) {
    if (this.collected) return;
    this.y = this.baseY + Math.sin(time * 2.2 + this.phase) * 6;
  }

  draw(ctx) {
    if (this.collected) return;
    const style = Collectible.STYLES[this.category] || Collectible.STYLES.uppercase;

    ctx.save();
    ctx.translate(this.x, this.y);

    // Token outer glow
    ctx.shadowColor = style.color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = style.bg;
    ctx.strokeStyle = style.color;
    ctx.lineWidth = 2;

    if (style.shape === "hex") {
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = (Math.PI / 3) * i - Math.PI / 2;
        const px = Math.cos(angle) * this.radius;
        const py = Math.sin(angle) * this.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (style.shape === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, this.radius - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (style.shape === "square") {
      ctx.beginPath();
      ctx.roundRect(-this.radius + 2, -this.radius + 2, (this.radius - 2) * 2, (this.radius - 2) * 2, 7);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -this.radius - 1);
      ctx.lineTo(this.radius + 1, 0);
      ctx.lineTo(0, this.radius + 1);
      ctx.lineTo(-this.radius - 1, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.shadowBlur = 0;

    // Symbol label
    ctx.fillStyle = style.color;
    ctx.font = '700 15px Consolas, "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.value, 0, 1);

    ctx.restore();
  }
}

// -------------------------------------------------------------------------
// 4. HTML5 Canvas 2D Renderer
// -------------------------------------------------------------------------
class CyberCanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.hasSizedArena = false;
    this.time = 0;
    this.particles = [];
    this.burstParticles = [];
    this.strengthRatio = 0;
    this.visualState = "initial"; // "initial" | "playing" | "success" | "failure"
    this.pulseIntensity = 0;
    this.rafId = null;

    this.player = new Player(0, 0);
    this.collectibles = [];
    this.obstacles = [];
    this.hazardsEnabled = false;
    this.advancedMode = false;
    this.currentDifficulty = DifficultyManager.stages.easy;
    this.onObstacleHit = null;
    this.onFrame = null;
    this.level = 1;
    this.challengePhase = 1;
    this.lastTimestamp = null;
    this.keysPressed = new Set();
    this.onTokenCollect = null;
    this.canCollectMore = () => true;
    this.audioCtx = null;

    this.resize();
    this.initAmbientParticles();
    this.initCollectibles();
    this.bindKeyboardInput();
    window.addEventListener("resize", () => this.resize());
  }

  playCollectSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === "suspended") this.audioCtx.resume();

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, this.audioCtx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.08, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.12);
    } catch {
      // Audio playback is optional
    }
  }

  spawnBurstAt(x, y, color, count = 14) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.25;
      const speed = 1.6 + Math.random() * 3.8;
      this.burstParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        color,
        radius: 2 + Math.random() * 2.2,
      });
    }
  }

  checkCollectibleCollisions() {
    if (this.visualState !== "playing") return;

    const collidedTokens = CollisionSystem.playerCollectibles(this.player, this.collectibles);
    for (const token of collidedTokens) {
      if (!this.canCollectMore()) {
        if (typeof this.onMaxLengthReached === "function") this.onMaxLengthReached();
        return;
      }

      token.collected = true;
      const style = Collectible.STYLES[token.category] || Collectible.STYLES.uppercase;
      this.spawnBurstAt(token.x, token.y, style.color, 16);
      this.playCollectSound();
      if (typeof this.onTokenCollect === "function") {
        this.onTokenCollect(token);
      }
    }
  }

  bindKeyboardInput() {
    const moveKeys = new Set([
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "w",
      "a",
      "s",
      "d",
    ]);

    window.addEventListener("keydown", (event) => {
      const target = event.target;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isTyping) return;

      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (moveKeys.has(key)) {
        event.preventDefault();
        this.keysPressed.add(key);
      }
    });

    window.addEventListener("keyup", (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      this.keysPressed.delete(key);
    });

    window.addEventListener("blur", () => {
      this.keysPressed.clear();
    });

    document.querySelectorAll("[data-move]").forEach((button) => {
      const keyByDirection = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
      const key = keyByDirection[button.dataset.move];
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        this.keysPressed.add(key);
        button.setPointerCapture(event.pointerId);
      });
      const release = () => this.keysPressed.delete(key);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
    });
  }

  getMovementInput() {
    return {
      up: this.keysPressed.has("ArrowUp") || this.keysPressed.has("w"),
      down: this.keysPressed.has("ArrowDown") || this.keysPressed.has("s"),
      left: this.keysPressed.has("ArrowLeft") || this.keysPressed.has("a"),
      right: this.keysPressed.has("ArrowRight") || this.keysPressed.has("d"),
    };
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bounds = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(320, bounds.width);
    this.height = Math.max(300, bounds.height);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Keep the player inside the arena after a resize.
    if (this.player) {
      if (bounds.width > 0 && !this.hasSizedArena) {
        this.player.setPosition(this.width * 0.5, this.height * 0.5);
        this.hasSizedArena = true;
      } else {
        this.player.x = Math.min(this.width - 35, Math.max(35, this.player.x || this.width * 0.5));
        this.player.y = Math.min(this.height - 35, Math.max(35, this.player.y || this.height * 0.5));
      }
    }
    this.setLevelPhase(this.level, this.challengePhase);
    this.layoutCollectibles();
  }

  setLevelPhase(level, phase) {
    this.level = level;
    this.challengePhase = phase;
    this.currentDifficulty = DifficultyManager.forProgress(level, phase);
    this.advancedMode = level === 2;
    this.hazardsEnabled = level === 2 && this.currentDifficulty.obstacleCount > 0;
    this.obstacles = [];
    if (!this.hazardsEnabled) return;

    const obstacleCount = this.currentDifficulty.obstacleCount;
    const speeds = this.currentDifficulty.speeds;
    const firstBeamWidth = Math.min(144, this.width * 0.2);
    const verticalHeight = Math.min(126, this.height * 0.23);
    this.obstacles.push(new CyberObstacle({
      type: "horizontal", x: this.width * 0.24, y: this.height * 0.3,
      minX: 55 + firstBeamWidth * 0.5, maxX: this.width - 55 - firstBeamWidth * 0.5, width: firstBeamWidth, height: 12,
      speed: speeds.horizontal, color: "#ff4f91", phase: 0,
    }));
    this.obstacles.push(new CyberObstacle({
      type: "vertical", x: this.width * 0.68, y: this.height * 0.4,
      minY: 55 + verticalHeight * 0.5, maxY: this.height - 55 - verticalHeight * 0.5, width: 13, height: verticalHeight,
      speed: speeds.vertical, color: "#6684ff", phase: 1,
    }));
    if (obstacleCount >= 3) {
      this.obstacles.push(new CyberObstacle({
        type: "horizontal", x: this.width * 0.74, y: this.height * 0.73,
        minX: 55 + Math.min(112, this.width * 0.16) * 0.5,
        maxX: this.width - 55 - Math.min(112, this.width * 0.16) * 0.5,
        width: Math.min(112, this.width * 0.16), height: 10,
        speed: speeds.secondary, color: "#35e6d2", phase: 1,
      }));
    }
    if (obstacleCount >= 4) {
      this.obstacles.push(new CyberObstacle({
        type: "oscillating", x: this.width * 0.48, y: this.height * 0.53,
        width: 38, height: 38, speed: speeds.orbit, rangeX: this.width * 0.18, rangeY: this.height * 0.13,
        color: "#bd70ff", phase: 0.5,
      }));
    }
  }

  initCollectibles() {
    const defs = [
      ..."ABCDEFGHJKLMNPQRSTUVWXYZ".split("").map((value) => ({ value, category: "uppercase" })),
      ..."abcdefghjkmnpqrstuvwxyz".split("").map((value) => ({ value, category: "lowercase" })),
      ..."123456789".split("").map((value) => ({ value, category: "number" })),
      ..."!@#$%&*?".split("").map((value) => ({ value, category: "special" })),
    ];

    this.collectibles = defs.map(
      (def) => new Collectible(def.value, def.category, 0, 0)
    );
    this.layoutCollectibles();
  }

  layoutCollectibles() {
    if (!this.collectibles || this.collectibles.length === 0) return;

    const minX = 34;
    const maxX = Math.max(minX + 100, this.width - 34);
    const minY = 34;
    const maxY = Math.max(minY + 100, this.height - 34);
    const placed = [];

    for (const token of this.collectibles) {
      let x = minX;
      let y = minY;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        if (this.advancedMode && token.category === "special") {
          const nearLeft = Math.random() < 0.5;
          x = nearLeft ? minX + Math.random() * 90 : maxX - Math.random() * 90;
          const placement = this.currentDifficulty.placement;
          const obstacleLane = this.obstacles.find((obstacle) => obstacle.type === "horizontal");
          const laneOffset = placement === "hazard-lanes" ? 36 : 58;
          y = placement === "edge-lanes" || !obstacleLane
            ? minY + Math.random() * (maxY - minY)
            : Math.max(minY, Math.min(maxY, obstacleLane.y + (Math.random() < 0.5 ? -1 : 1) * laneOffset));
        } else {
          x = minX + Math.random() * (maxX - minX);
          y = minY + Math.random() * (maxY - minY);
        }

        const tooClose = placed.some((p) => Math.hypot(p.x - x, p.y - y) < 33);
        if (!tooClose) break;
      }
      placed.push({ x, y });
      token.setBasePosition(x, y);
    }
  }

  respawnCollectibles() {
    this.initCollectibles();
  }

  initAmbientParticles() {
    this.particles = [];
    const count = 42;
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.25 - Math.random() * 0.45,
        radius: 1.2 + Math.random() * 2.2,
        hue: Math.random() > 0.45 ? "blue" : "purple",
      });
    }
  }

  setStrength(ratio) {
    this.strengthRatio = Math.max(0, Math.min(1, ratio));
  }

  setState(state) {
    this.visualState = state;
    if (state === "success") {
      this.pulseIntensity = 1;
      this.spawnBurst("#2cff9a", 28);
    } else if (state === "failure") {
      this.pulseIntensity = 0.85;
      this.spawnBurst("#ff4d7d", 16);
    }
  }

  spawnBurst(color, count) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.2;
      const speed = 2 + Math.random() * 4.5;
      this.burstParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        color,
        radius: 2 + Math.random() * 2.5,
      });
    }
  }

  getAccentColor() {
    if (this.visualState === "success") return "44, 255, 154";
    if (this.visualState === "failure") return "255, 77, 125";
    if (this.strengthRatio >= 1) return "0, 229, 255";
    return "180, 76, 255";
  }

  drawBackgroundGrid() {
    const ctx = this.ctx;
    const palette = this.advancedMode
      ? ["#11162f", "#080d1d", "#03050d"]
      : ["#10183a", "#080d1f", "#04060e"];
    const gradient = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      60,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.75
    );
    gradient.addColorStop(0, palette[0]);
    gradient.addColorStop(0.55, palette[1]);
    gradient.addColorStop(1, palette[2]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);

    const gridSize = 48;
    const offsetY = (this.time * 18) % gridSize;
    ctx.strokeStyle = this.advancedMode ? "rgba(111, 104, 255, 0.11)" : "rgba(0, 229, 255, 0.065)";
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = 0; x <= this.width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = -gridSize + offsetY; y <= this.height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();
  }

  drawSecurityCore() {
    const ctx = this.ctx;
    const cx = this.width / 2;
    const cy = this.height / 2;
    const baseRadius = Math.min(this.width, this.height) * 0.24;
    const accent = this.getAccentColor();

    ctx.save();
    ctx.translate(cx, cy);

    // Outer rotating dashed ring
    ctx.rotate(this.time * 0.25);
    ctx.strokeStyle = `rgba(${accent}, ${0.18 + this.pulseIntensity * 0.25})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 16]);
    ctx.beginPath();
    ctx.arc(0, 0, baseRadius + 24 + this.pulseIntensity * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Progress arc reflecting current password requirement completion
    ctx.rotate(-this.time * 0.25 - Math.PI / 2);
    ctx.strokeStyle = `rgba(0, 229, 255, 0.14)`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, baseRadius, 0, Math.PI * 2);
    ctx.stroke();

    if (this.strengthRatio > 0) {
      ctx.strokeStyle = `rgba(${accent}, 0.55)`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, baseRadius, 0, Math.PI * 2 * this.strengthRatio);
      ctx.stroke();
    }

    // Minimalist geometric shield placeholder shape
    ctx.fillStyle = `rgba(${accent}, 0.06)`;
    ctx.strokeStyle = `rgba(${accent}, 0.22)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(42, -26);
    ctx.lineTo(36, 22);
    ctx.lineTo(0, 52);
    ctx.lineTo(-36, 22);
    ctx.lineTo(-42, -26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  drawParticles() {
    const ctx = this.ctx;
    // Draw subtle cyber-network connections between nearby floating particles
    ctx.lineWidth = 0.7;
    for (let i = 0; i < this.particles.length; i += 1) {
      const a = this.particles[i];
      for (let j = i + 1; j < this.particles.length; j += 1) {
        const b = this.particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 130) {
          const alpha = (1 - dist / 130) * 0.14;
          ctx.strokeStyle = `rgba(0, 229, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -10) {
        p.y = this.height + 10;
        p.x = Math.random() * this.width;
      }
      if (p.x < -10) p.x = this.width + 10;
      if (p.x > this.width + 10) p.x = -10;

      ctx.fillStyle =
        p.hue === "blue"
          ? "rgba(0, 229, 255, 0.55)"
          : "rgba(180, 76, 255, 0.55)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = this.burstParticles.length - 1; i >= 0; i -= 1) {
      const b = this.burstParticles[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.96;
      b.vy *= 0.96;
      b.life -= 0.025;

      if (b.life <= 0) {
        this.burstParticles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = b.life;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderFrame(timestamp = performance.now()) {
    if (this.lastTimestamp === null) this.lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;

    this.time += dt;
    this.pulseIntensity *= 0.94;
    if (typeof this.onFrame === "function") this.onFrame(timestamp);

    this.drawBackgroundGrid();
    this.drawParticles();

    if (this.hazardsEnabled) {
      if (this.visualState === "playing") this.obstacles.forEach((obstacle) => obstacle.update(dt));
      this.obstacles.forEach((obstacle) => obstacle.draw(this.ctx));
    }

    // Update and render collectible password tokens
    for (const token of this.collectibles) {
      token.update(this.time);
      token.draw(this.ctx);
    }

    // Update and render player character with keyboard input & Canvas bounds
    if (this.visualState === "playing") {
      this.player.update(dt, this.getMovementInput(), { width: this.width, height: this.height });
      if (this.hazardsEnabled) this.checkObstacleCollisions();
    }
    this.checkCollectibleCollisions();
    this.player.draw(this.ctx, this.time);

    this.rafId = window.requestAnimationFrame((ts) => this.renderFrame(ts));
  }

  checkObstacleCollisions() {
    if (this.time < this.player.invulnerableUntil) return;
    const obstacle = CollisionSystem.playerObstacle(this.player, this.obstacles);
    if (!obstacle) return;
    CollisionSystem.resolvePlayerObstacle(this.player, obstacle);
    this.player.invulnerableUntil = this.time + 1.6;
    this.spawnBurstAt(this.player.x, this.player.y, "#ff5d93", 10);
    if (typeof this.onObstacleHit === "function") this.onObstacleHit();
  }

  start() {
    if (this.rafId === null) {
      this.renderFrame();
    }
  }
}

// -------------------------------------------------------------------------
// 4. DOM Controller
// -------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("gameCanvas");

  // Screens (only one active at a time)
  const screens = {
    menu: document.getElementById("mainMenuScreen"),
    levelIntro: document.getElementById("levelIntroScreen"),
    instructions: document.getElementById("instructionsScreen"),
    credits: document.getElementById("creditsScreen"),
    playing: document.getElementById("gameplayPanel"),
    complete: document.getElementById("completeScreen"),
    victory: document.getElementById("victoryScreen"),
    levelComplete: document.getElementById("levelCompleteScreen"),
    gameOver: document.getElementById("gameOverScreen"),
    paused: document.getElementById("pauseScreen"),
  };

  // Menu & Navigation buttons
  const playGameBtn = document.getElementById("playGameBtn");
  const howToPlayBtn = document.getElementById("howToPlayBtn");
  const creditsBtn = document.getElementById("creditsBtn");
  const instructionsPlayBtn = document.getElementById("instructionsPlayBtn");
  const startLevelBtn = document.getElementById("startLevelBtn");
  const introBackBtn = document.getElementById("introBackBtn");
  const instructionsBackBtn = document.getElementById("instructionsBackBtn");
  const creditsBackBtn = document.getElementById("creditsBackBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const completeBackBtn = document.getElementById("completeBackBtn");
  const continueLevelBtn = document.getElementById("continueLevelBtn");
  const levelCompleteMenuBtn = document.getElementById("levelCompleteMenuBtn");
  const replayLevelBtn = document.getElementById("replayLevelBtn");
  const menuNavBtn = document.getElementById("menuNavBtn");
  const resetBtn = document.getElementById("resetBtn");
  const retryRoundBtn = document.getElementById("retryRoundBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const gameOverReplayBtn = document.getElementById("gameOverReplayBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const gameOverScore = document.getElementById("gameOverScore");
  const gameOverChallenges = document.getElementById("gameOverChallenges");
  const gameOverLevel = document.getElementById("gameOverLevel");
  const gameOverReason = document.getElementById("gameOverReason");
  const victoryFinalScore = document.getElementById("victoryFinalScore");
  const victoryLevelsCompleted = document.getElementById("victoryLevelsCompleted");
  const victoryChallengesCompleted = document.getElementById("victoryChallengesCompleted");
  const victoryAchievement = document.getElementById("victoryAchievement");
  const victoryPlayAgainBtn = document.getElementById("victoryPlayAgainBtn");
  const victoryMenuBtn = document.getElementById("victoryMenuBtn");
  const finalScoreValue = document.getElementById("finalScoreValue");
  const roundValue = document.getElementById("roundValue");
  const roundShort = document.getElementById("roundShort");
  const timerValue = document.getElementById("timerValue");
  const timerStat = document.getElementById("timerStat");
  const timerLabel = document.getElementById("timerLabel");
  const timerWarning = document.getElementById("timerWarning");
  const timerTrack = document.getElementById("timerTrack");
  const timerProgress = document.getElementById("timerProgress");
  const difficultyValue = document.getElementById("difficultyValue");
  const securityRating = document.getElementById("securityRating");
  const levelHeading = document.getElementById("levelHeading");
  const levelOneChip = document.getElementById("levelOneChip");
  const levelTwoChip = document.getElementById("levelTwoChip");
  const arenaModeText = document.getElementById("arenaModeText");
  const blockerStatus = document.getElementById("blockerStatus");
  const lifeStat = document.getElementById("lifeStat");
  const livesValue = document.getElementById("livesValue");
  const introLevelTag = document.getElementById("introLevelTag");
  const introDifficulty = document.getElementById("introDifficulty");
  const introTitle = document.getElementById("introTitle");
  const introObjective = document.getElementById("introObjective");
  const introEditText = document.getElementById("introEditText");
  const introRulesHeading = document.getElementById("introRulesHeading");
  const introRulesCount = document.getElementById("introRulesCount");
  const introRequirements = document.getElementById("introRequirements");
  const levelFinalScore = document.getElementById("levelFinalScore");
  const levelScoreLabel = document.getElementById("levelScoreLabel");
  const levelChallengeCount = document.getElementById("levelChallengeCount");
  const levelAchievement = document.getElementById("levelAchievement");
  const levelCompleteTitle = document.getElementById("levelCompleteTitle");
  const levelCompleteMessage = document.getElementById("levelCompleteMessage");

  const passwordInput = document.getElementById("passwordInput");
  const toggleVisibilityBtn = document.getElementById("toggleVisibilityBtn");
  const submitBtn = document.getElementById("submitBtn");
  const removeLastBtn = document.getElementById("removeLastBtn");
  const clearBtn = document.getElementById("clearBtn");

  const MAX_PASSWORD_LENGTH = 16;
  let constructedPassword = "";
  let collectedCharacterCount = 0;
  let lastMaxLengthNotice = 0;
  let timerDurationMs = DifficultyManager.stages.easy.timerSeconds * 1000;
  let timerEndsAt = 0;
  let timerActive = false;
  let timerPausedAt = null;
  let lastTimerSecond = null;
  let roundFailed = false;

  const scorePanel = document.getElementById("scorePanel");
  const levelHudValue = document.getElementById("levelHudValue");
  const passwordLength = document.getElementById("passwordLength");
  const collectedCount = document.getElementById("collectedCount");
  const challengeProgressText = document.getElementById("challengeProgressText");
  const challengeProgressTrack = document.getElementById("challengeProgressTrack");
  const challengeProgressFill = document.getElementById("challengeProgressFill");
  const scoreValue = document.getElementById("scoreValue");
  const scorePopup = document.getElementById("scorePopup");
  const verifiedCount = document.getElementById("verifiedCount");
  const stateBadge = document.getElementById("stateBadge");
  const strengthFill = document.getElementById("strengthFill");
  const strengthLabel = document.getElementById("strengthLabel");
  const charCount = document.getElementById("charCount");
  const reqProgress = document.getElementById("reqProgress");
  const challengeLabel = document.getElementById("challengeLabel");
  const requirementsList = document.getElementById("requirementsList");
  const feedbackBanner = document.getElementById("feedbackBanner");
  let reqItems = [];

  function renderRequirements(challenge) {
    if (!challenge || !requirementsList) return;
    if (challengeLabel) challengeLabel.textContent = challenge.name;
    requirementsList.innerHTML = "";
    reqItems = challenge.rules.map((rule) => {
      const li = document.createElement("li");
      li.className = "req-item";
      li.dataset.req = rule.id;
      li.innerHTML = `
        <span class="req-indicator" aria-hidden="true"></span>
        <span class="req-text">${rule.label}</span>
      `;
      requirementsList.appendChild(li);
      return li;
    });
  }

  function getActiveRules() {
    return GameStateManager.currentChallenge
      ? GameStateManager.currentChallenge.rules
      : [];
  }

  let displayedScore = 0;
  let scoreAnimId = null;
  let currentScreen = "menu";

  function showScreen(screenName) {
    const previousScreen = currentScreen;
    currentScreen = screenName;
    for (const [key, element] of Object.entries(screens)) {
      if (element) {
        element.classList.toggle("hidden", key !== screenName);
      }
    }

    const inGameplay = screenName === "playing";
    const screenStates = {
      menu: "MENU", instructions: "INSTRUCTIONS", credits: "MENU", levelIntro: "LEVEL_INTRO",
      playing: "PLAYING", levelComplete: "LEVEL_COMPLETE", gameOver: "GAME_OVER",
      victory: "VICTORY", paused: "PAUSED", complete: "VICTORY",
    };
    GameStateManager.screenState = screenStates[screenName] || "MENU";
    if (screenName !== "playing" && screenName !== "paused") stopChallengeTimer();
    document.querySelector(".hud-header").classList.remove("hidden");
    menuNavBtn.classList.toggle("hidden", !inGameplay);
    resetBtn.classList.toggle("hidden", !inGameplay);
    pauseBtn.classList.toggle("hidden", !inGameplay);

    if (screenName === "complete" && finalScoreValue) {
      finalScoreValue.textContent = `${GameStateManager.score}`;
    }

    renderer.setState(inGameplay ? "playing" : "initial");
    if (inGameplay && previousScreen !== "paused") renderer.resize();
  }

  function animateScoreTo(target, delta = 0) {
    if (scoreAnimId) window.cancelAnimationFrame(scoreAnimId);
    const start = displayedScore;
    const duration = 450;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      displayedScore = Math.round(start + (target - start) * eased);
      scoreValue.textContent = `${displayedScore}`.padStart(4, "0");
      if (progress < 1) {
        scoreAnimId = window.requestAnimationFrame(step);
      } else {
        scoreAnimId = null;
      }
    }

    scoreAnimId = window.requestAnimationFrame(step);

    if (delta > 0 && scorePanel && scorePopup) {
      scorePanel.classList.remove("score-bump");
      scorePopup.classList.remove("active");
      void scorePanel.offsetWidth;
      scorePopup.textContent = `+${delta}`;
      scorePanel.classList.add("score-bump");
      scorePopup.classList.add("active");
    }
  }

  const renderer = new CyberCanvasRenderer(canvas);
  renderer.canCollectMore = () => constructedPassword.length < MAX_PASSWORD_LENGTH;
  renderer.onTokenCollect = (token) => {
    if (constructedPassword.length >= MAX_PASSWORD_LENGTH) return;
    const collectionPoints = GameStateManager.collectCharacter(token.value, constructedPassword);
    constructedPassword += token.value;
    collectedCharacterCount += 1;
    passwordInput.value = constructedPassword;
    if (collectionPoints) updateHud(collectionPoints);
    const evaluation = PasswordValidator.evaluate(constructedPassword, getActiveRules());
    updateChecklist(evaluation, false);
    setFeedback(
      `Collected "${token.value}" (${token.category})${collectionPoints ? `: +${collectionPoints} points` : ""}. Current length: ${constructedPassword.length}/${MAX_PASSWORD_LENGTH}.`,
      "neutral",
      "COLLECTED",
      "state-playing"
    );
  };
  renderer.onMaxLengthReached = () => {
    const now = performance.now();
    if (now - lastMaxLengthNotice < 1200) return;
    lastMaxLengthNotice = now;
    setFeedback(
      `Maximum password length (${MAX_PASSWORD_LENGTH} characters) reached. Submit or remove characters to collect more.`,
      "warning",
      "MAX LENGTH",
      "state-failure"
    );
  };
  renderer.onObstacleHit = () => {
    const livesRemaining = GameStateManager.loseLife();
    renderLives();
    lifeStat.classList.remove("life-hit");
    void lifeStat.offsetWidth;
    lifeStat.classList.add("life-hit");
    window.setTimeout(() => lifeStat.classList.remove("life-hit"), 520);
    if (timerActive) timerEndsAt -= 5000;
    setFeedback(
      timerActive
        ? `Blocker collision! One life and 5 seconds lost. ${livesRemaining} ${livesRemaining === 1 ? "life" : "lives"} remaining.`
        : `Blocker collision! One life lost. ${livesRemaining} ${livesRemaining === 1 ? "life" : "lives"} remaining.`,
      "warning",
      "COLLISION",
      "state-failure"
    );
    if (livesRemaining <= 0) triggerGameOver();
    else if (timerActive) updateChallengeTimer(performance.now());
  };
  renderer.onFrame = (timestamp) => updateChallengeTimer(timestamp);
  renderer.start();

  function updateRoundHud() {
    const currentLevel = GameStateManager.currentLevel;
    const currentRound = GameStateManager.currentRound;
    const roundsInLevel = GameStateManager.LEVEL_CONFIG[currentLevel]?.challengeCount || 1;
    const difficulty = DifficultyManager.forProgress(currentLevel, currentRound);
    const roundText = `${String(currentRound).padStart(2, "0")} / ${String(roundsInLevel).padStart(2, "0")}`;
    roundValue.textContent = roundText;
    roundShort.textContent = String(currentRound).padStart(2, "0");
    levelHeading.textContent = `LEVEL ${String(currentLevel).padStart(2, "0")}`;
    levelHudValue.textContent = String(currentLevel).padStart(2, "0");
    levelOneChip.classList.toggle("active", currentLevel === 1);
    levelTwoChip.classList.toggle("active", currentLevel === 2);
    renderer.setLevelPhase(currentLevel, currentRound);
    difficultyValue.textContent = difficulty.label;
    difficultyValue.style.color = {
      easy: "#49e4d8",
      medium: "#ffba62",
      hard: "#ff6488",
    }[difficulty.id];
    document.body.classList.toggle("level-two-mode", currentLevel === 2);
    arenaModeText.textContent = currentLevel === 1
      ? "FREE EXPLORATION / NO BLOCKERS"
      : `${difficulty.label} SECURITY / ${difficulty.obstacleCount} BLOCKERS / ${difficulty.timerSeconds}S`;
    blockerStatus.textContent = `${currentLevel === 1 ? 0 : difficulty.obstacleCount} ACTIVE`;
    lifeStat.classList.remove("hidden");
    timerStat.classList.toggle("untimed", currentLevel === 1);
    timerTrack.classList.toggle("hidden", currentLevel === 1);
    timerLabel.firstChild.textContent = currentLevel === 1 ? "TIME STATUS " : "TIME LEFT ";
    if (currentLevel === 1) {
      timerStat.classList.remove("low-time");
      timerActive = false;
      timerWarning.classList.add("hidden");
      timerValue.textContent = "NO LIMIT";
      timerProgress.style.width = "100%";
    }
    renderLives();
  }

  function renderLives() {
    const remaining = Math.max(0, GameStateManager.lives);
    livesValue.textContent = GameStateManager.currentLevel === 1 ? "UNLIMITED" : `${remaining} / ${GameStateManager.MAX_LIVES}`;
    livesValue.classList.toggle("critical", GameStateManager.currentLevel === 2 && remaining === 1);
  }

  function triggerGameOver(reason = "Architect-01 ran out of lives.") {
    if (GameStateManager.screenState === "GAME_OVER" || GameStateManager.screenState === "VICTORY") return;
    GameStateManager.state = "gameover";
    stopChallengeTimer();
    gameOverScore.textContent = `${GameStateManager.score}`.padStart(4, "0");
    const challengeCount = GameStateManager.LEVEL_CONFIG[GameStateManager.currentLevel].challengeCount;
    gameOverChallenges.textContent = `${GameStateManager.getLevelRunChallengeCount()} / ${challengeCount}`;
    gameOverLevel.textContent = String(GameStateManager.currentLevel).padStart(2, "0");
    gameOverReason.textContent = reason;
    showScreen("gameOver");
  }

  function startChallengeTimer() {
    roundFailed = false;
    retryRoundBtn.classList.add("hidden");
    timerPausedAt = null;
    lastTimerSecond = null;
    if (GameStateManager.currentLevel !== 2) {
      timerActive = false;
      timerValue.textContent = "NO LIMIT";
      timerWarning.classList.add("hidden");
      timerTrack.classList.add("hidden");
      return;
    }
    timerActive = true;
    timerTrack.classList.remove("hidden");
    timerDurationMs = DifficultyManager.forProgress(GameStateManager.currentLevel, GameStateManager.currentRound).timerSeconds * 1000;
    timerEndsAt = performance.now() + timerDurationMs;
    updateChallengeTimer(performance.now());
  }

  function stopChallengeTimer() {
    timerActive = false;
    timerPausedAt = null;
  }

  function updateChallengeTimer(timestamp) {
    if (!timerActive || currentScreen !== "playing" || timerPausedAt !== null) return;
    const remainingMs = Math.max(0, timerEndsAt - timestamp);
    const totalSeconds = Math.ceil(remainingMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (totalSeconds !== lastTimerSecond) {
      timerValue.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
      lastTimerSecond = totalSeconds;
    }
    timerProgress.style.width = `${(remainingMs / timerDurationMs) * 100}%`;
    const isLow = remainingMs > 0 && remainingMs <= 15000;
    timerStat.classList.toggle("low-time", isLow);
    timerWarning.classList.toggle("hidden", !isLow);
    if (remainingMs <= 0) expireChallenge();
  }

  function expireChallenge() {
    if (roundFailed) return;
    roundFailed = true;
    stopChallengeTimer();
    renderer.setState("failure");
    setFeedback("Time's Up! The challenge timer expired.", "error", "TIME UP", "state-failure");
    triggerGameOver("Time expired before the password challenge was completed.");
  }

  function updateChecklist(evaluation, highlightMissing = false) {
    for (const item of reqItems) {
      const reqId = item.dataset.req;
      const isSatisfied = Boolean(evaluation.results[reqId]);
      item.classList.remove("satisfied", "missing");

      if (isSatisfied) {
        item.classList.add("satisfied");
      } else if (highlightMissing) {
        item.classList.add("missing");
      }
    }

    reqProgress.textContent = `${evaluation.passedCount} / ${evaluation.total}`;
    strengthFill.style.width = `${evaluation.strengthPercent}%`;
    strengthLabel.textContent = `${evaluation.strengthCategory} (${evaluation.strengthPercent}%)`;
    securityRating.textContent = evaluation.passedCount === 0 ? "UNTESTED" : evaluation.strengthCategory.toUpperCase();
    const colorMap = {
      Weak: "#ff4d7d",
      Medium: "#ff9f43",
      Strong: "#00e5ff",
      "Very Strong": "#2cff9a",
    };
    strengthLabel.style.color = colorMap[evaluation.strengthCategory] || "#eef4ff";
    charCount.textContent = `${constructedPassword.length} / ${MAX_PASSWORD_LENGTH}`;
    passwordLength.textContent = `${constructedPassword.length} / ${MAX_PASSWORD_LENGTH}`;
    collectedCount.textContent = `${collectedCharacterCount}`;
    const totalChallenges = GameStateManager.LEVEL_CONFIG[GameStateManager.currentLevel]?.challengeCount || 1;
    const completedChallenges = GameStateManager.getLevelRunChallengeCount();
    challengeProgressText.textContent = `${completedChallenges} / ${totalChallenges} CLEARED`;
    challengeProgressTrack.setAttribute("aria-valuemax", `${totalChallenges}`);
    challengeProgressTrack.setAttribute("aria-valuenow", `${completedChallenges}`);
    challengeProgressFill.style.width = `${(completedChallenges / totalChallenges) * 100}%`;
    renderer.setStrength(evaluation.strengthPercent / 100);
  }

  function updateHud(pointsAwarded = 0) {
    animateScoreTo(GameStateManager.score, pointsAwarded);
    verifiedCount.textContent = `${GameStateManager.submittedPasswords.size}`;
    updateChecklist(PasswordValidator.evaluate(constructedPassword, getActiveRules()), false);
  }

  function setFeedback(text, tone, badgeText, badgeClass) {
    feedbackBanner.textContent = text;
    feedbackBanner.className = `feedback-banner ${tone}`;
    stateBadge.textContent = badgeText;
    stateBadge.className = `state-badge ${badgeClass}`;
  }

  function resetGameplayVariables() {
    GameStateManager.reset();
    displayedScore = 0;
    scoreValue.textContent = "0000";
    verifiedCount.textContent = "0";
    renderer.setLevelPhase(1, 1);
    resetLevelTemporaryState();
    updateRoundHud();
    renderRequirements(GameStateManager.currentChallenge);
    updateChecklist(PasswordValidator.evaluate("", getActiveRules()), false);
    setFeedback(
      "Move with Arrow keys / WASD to collect tokens or type directly, then click Submit.",
      "neutral",
      "READY",
      "state-playing"
    );
  }

  function handleStart() {
    resetGameplayVariables();
    prepareLevelIntro(1);
    showScreen("levelIntro");
  }

  function startCurrentLevel() {
    GameStateManager.startGame();
    showScreen("playing");
    updateRoundHud();
    startChallengeTimer();
    passwordInput.blur();
  }

  function prepareLevelIntro(level) {
    const levelChallenges = level === 1
      ? [PasswordValidator.generateRequirements(1)]
      : [4, 5, 6].map((challengeNumber) => PasswordValidator.generateRequirements(challengeNumber));
    introDifficulty.classList.toggle("hidden", level === 1);
    introLevelTag.textContent = level === 1 ? "LEVEL 01 / TRAINING" : "LEVEL 02 / FIREWALL RUN";
    introTitle.textContent = level === 1 ? "Build your first strong password." : "Secure the firewall network.";
    introObjective.textContent = level === 1
      ? "Explore the training zone, collect character fragments, and complete three password challenges."
      : "Complete three advanced password challenges with three lives. Each challenge has 60 seconds; blocker count and speed rise from Easy to Hard.";
    introEditText.textContent = level === 1
      ? "Use Undo or Clear to correct your password, then choose Verify. This training level has no timer or blockers."
      : "Use Undo or Clear to edit your password, then choose Verify. Firewall contact costs five seconds.";
    startLevelBtn.textContent = level === 1 ? "BEGIN TRAINING" : "BEGIN FIREWALL RUN";
    renderer.setLevelPhase(level, GameStateManager.currentRound);
    introRulesHeading.textContent = level === 1 ? "CHALLENGE 1 REQUIREMENTS" : "LEVEL 2 / CHALLENGE REQUIREMENTS";
    introRulesCount.textContent = `${levelChallenges.length} ${levelChallenges.length === 1 ? "CHALLENGE" : "CHALLENGES"}`;
    introRequirements.replaceChildren();
    levelChallenges.forEach((challenge, challengeIndex) => {
      const card = document.createElement("article");
      card.className = "intro-rule-card";
      const title = document.createElement("h4");
      const challengeStage = level === 2
        ? DifficultyManager.stages[DifficultyManager.levelTwoSequence[challengeIndex]]
        : null;
      title.textContent = challengeStage ? `${challenge.name} / ${challengeStage.label}` : challenge.name;
      const list = document.createElement("ul");
      challenge.rules.forEach((rule) => {
        const item = document.createElement("li");
        item.textContent = rule.label;
        list.appendChild(item);
      });
      card.append(title, list);
      introRequirements.appendChild(card);
    });
  }

  function handleSubmit() {
    if (currentScreen !== "playing" || roundFailed) return;
    updateChallengeTimer(performance.now());
    if (currentScreen !== "playing" || roundFailed) return;
    const result = GameStateManager.submitPassword(passwordInput.value);
    const highlightMissing = result.status === "invalid" || result.status === "empty";

    updateChecklist(result.evaluation, highlightMissing);
    updateHud(result.pointsAwarded);

    if (result.status === "success") {
      stopChallengeTimer();
      const difficultyNotice = result.difficultyChanged
        ? `SECURITY LEVEL INCREASED. SYSTEM DIFFICULTY: ${result.nextDifficulty.label}. `
        : "";
      setFeedback(`${difficultyNotice}${result.message}`, "success", result.difficultyChanged ? "LEVEL UP" : "ACCEPTED", "state-success");
      renderer.setState("success");
      if (result.levelCompleted) {
        showLevelVictory(result);
        return;
      }
      constructedPassword = "";
      collectedCharacterCount = 0;
      passwordInput.value = "";
      updateRoundHud();
      startChallengeTimer();
      renderRequirements(result.nextChallenge);
      updateChecklist(PasswordValidator.evaluate("", getActiveRules()), false);
      renderer.respawnCollectibles();
      renderer.setState("playing");
    } else if (result.status === "duplicate") {
      setFeedback(result.message, "warning", "DUPLICATE", "state-failure");
      renderer.setState("playing");
    } else {
      setFeedback(result.message, "error", "REJECTED", "state-failure");
      renderer.setState("playing");
    }
  }

  function handleRemoveLast() {
    if (constructedPassword.length === 0) return;
    constructedPassword = constructedPassword.slice(0, -1);
    passwordInput.value = constructedPassword;
    const evaluation = PasswordValidator.evaluate(constructedPassword, getActiveRules());
    updateChecklist(evaluation, false);
    setFeedback(
      `Removed last character. Current length: ${constructedPassword.length}/${MAX_PASSWORD_LENGTH}.`,
      "neutral",
      "READY",
      "state-playing"
    );
  }

  function handleClear() {
    constructedPassword = "";
    passwordInput.value = "";
    const emptyEval = PasswordValidator.evaluate("", getActiveRules());
    updateChecklist(emptyEval, false);
    setFeedback(
      "Password cleared. Collect new tokens or enter a password to verify.",
      "neutral",
      "READY",
      "state-playing"
    );
    renderer.setState("playing");
    passwordInput.focus();
  }

  function handleBackToMenu() {
    stopChallengeTimer();
    document.body.classList.remove("level-two-mode");
    showScreen("menu");
  }

  function pauseGame() {
    if (currentScreen !== "playing") return;
    timerPausedAt = timerActive ? performance.now() : null;
    renderer.keysPressed.clear();
    GameStateManager.state = "paused";
    showScreen("paused");
  }

  function resumeGame() {
    if (currentScreen !== "paused") return;
    const now = performance.now();
    if (timerActive && timerPausedAt !== null) timerEndsAt += now - timerPausedAt;
    timerPausedAt = null;
    GameStateManager.state = "playing";
    showScreen("playing");
    updateChallengeTimer(now);
  }

  function continueToLevelTwo() {
    const nextLevel = GameStateManager.currentLevel + 1;
    if (!GameStateManager.beginLevel(nextLevel)) return;
    renderer.setLevelPhase(nextLevel, GameStateManager.currentRound);
    resetLevelTemporaryState();
    updateRoundHud();
    renderRequirements(GameStateManager.currentChallenge);
    updateChecklist(PasswordValidator.evaluate("", getActiveRules()), false);
    prepareLevelIntro(nextLevel);
    showScreen("levelIntro");
  }

  function resetLevelTemporaryState() {
    constructedPassword = "";
    collectedCharacterCount = 0;
    lastMaxLengthNotice = 0;
    passwordInput.value = "";
    passwordInput.type = "text";
    toggleVisibilityBtn.textContent = "HIDE";
    renderer.respawnCollectibles();
    renderer.keysPressed.clear();
    renderer.player.setPosition(renderer.width / 2, renderer.height / 2);
    renderer.player.vx = 0;
    renderer.player.vy = 0;
    renderer.player.invulnerableUntil = 0;
    retryRoundBtn.classList.add("hidden");
    roundFailed = false;
  }

  function showLevelVictory(result) {
    stopChallengeTimer();
    const level = result.levelNumber;
    if (level === 2) {
      showFinalVictory(result);
      return;
    }
    const config = GameStateManager.LEVEL_CONFIG[level];
    levelScoreLabel.textContent = "FINAL SCORE";
    levelFinalScore.textContent = `${GameStateManager.score}`.padStart(4, "0");
    levelChallengeCount.textContent = `${GameStateManager.getCompletedChallengeCount(level)} / ${config.challengeCount}`;
    levelAchievement.textContent = result.evaluation.strengthCategory === "Very Strong"
      ? "VERY STRONG PASSWORD ARCHITECT"
      : "SECURITY RULES VERIFIED";
    levelCompleteTitle.textContent = `LEVEL ${level} COMPLETED`;
    levelCompleteMessage.textContent = `Excellent work! You completed all ${config.challengeCount} challenges and secured this level.`;

    const nextLevel = level + 1;
    const canContinue = Boolean(GameStateManager.LEVEL_CONFIG[nextLevel] && GameStateManager.unlockedLevel >= nextLevel);
    continueLevelBtn.disabled = !canContinue;
    continueLevelBtn.textContent = canContinue ? `CONTINUE TO LEVEL ${nextLevel}` : "NEXT LEVEL UNAVAILABLE";
    replayLevelBtn.textContent = `REPLAY LEVEL ${level}`;
    renderer.setLevelPhase(level, GameStateManager.currentRound);
    renderer.hazardsEnabled = false;
    showScreen("levelComplete");
  }

  function showFinalVictory(result) {
    stopChallengeTimer();
    const totalChallenges = Object.values(GameStateManager.LEVEL_CONFIG)
      .reduce((total, config) => total + config.challengeCount, 0);
    victoryFinalScore.textContent = `${GameStateManager.score}`.padStart(4, "0");
    victoryLevelsCompleted.textContent = `${GameStateManager.completedLevels.size} / ${Object.keys(GameStateManager.LEVEL_CONFIG).length}`;
    victoryChallengesCompleted.textContent = `${GameStateManager.completedChallenges.size} / ${totalChallenges}`;
    victoryAchievement.textContent = result.evaluation.strengthCategory === "Very Strong"
      ? "MASTER PASSWORD ARCHITECT / VERY STRONG SECURITY"
      : "MASTER PASSWORD ARCHITECT / FIREWALL SECURED";
    renderer.hazardsEnabled = false;
    showScreen("victory");
  }

  function replayCurrentLevel() {
    const level = GameStateManager.currentLevel;
    if (!GameStateManager.beginLevel(level, { replay: true })) return;
    renderer.setLevelPhase(level, GameStateManager.currentRound);
    resetLevelTemporaryState();
    updateRoundHud();
    renderRequirements(GameStateManager.currentChallenge);
    updateChecklist(PasswordValidator.evaluate("", getActiveRules()), false);
    setFeedback("Level replay started. Your run score is preserved.", "neutral", "READY", "state-playing");
    GameStateManager.startGame();
    showScreen("playing");
    updateRoundHud();
    startChallengeTimer();
  }

  function retryRound() {
    renderer.setLevelPhase(GameStateManager.currentLevel, GameStateManager.currentRound);
    resetLevelTemporaryState();
    updateChecklist(PasswordValidator.evaluate("", getActiveRules()), false);
    setFeedback("Round restarted. Collect the fragments and watch the moving barriers.", "neutral", "READY", "state-playing");
    renderer.setState("playing");
    startChallengeTimer();
  }

  // Navigation event listeners
  playGameBtn.addEventListener("click", handleStart);
  instructionsPlayBtn.addEventListener("click", handleStart);
  playAgainBtn.addEventListener("click", handleStart);
  resetBtn.addEventListener("click", replayCurrentLevel);
  startLevelBtn.addEventListener("click", startCurrentLevel);
  continueLevelBtn.addEventListener("click", continueToLevelTwo);
  replayLevelBtn.addEventListener("click", replayCurrentLevel);
  introBackBtn.addEventListener("click", handleBackToMenu);
  levelCompleteMenuBtn.addEventListener("click", handleBackToMenu);
  retryRoundBtn.addEventListener("click", retryRound);
  pauseBtn.addEventListener("click", pauseGame);
  resumeBtn.addEventListener("click", resumeGame);
  pauseMenuBtn.addEventListener("click", handleBackToMenu);
  gameOverReplayBtn.addEventListener("click", replayCurrentLevel);
  gameOverMenuBtn.addEventListener("click", handleBackToMenu);
  victoryPlayAgainBtn.addEventListener("click", handleStart);
  victoryMenuBtn.addEventListener("click", handleBackToMenu);

  howToPlayBtn.addEventListener("click", () => showScreen("instructions"));
  creditsBtn.addEventListener("click", () => showScreen("credits"));

  instructionsBackBtn.addEventListener("click", handleBackToMenu);
  creditsBackBtn.addEventListener("click", handleBackToMenu);
  completeBackBtn.addEventListener("click", handleBackToMenu);
  menuNavBtn.addEventListener("click", handleBackToMenu);

  submitBtn.addEventListener("click", handleSubmit);
  removeLastBtn.addEventListener("click", handleRemoveLast);
  clearBtn.addEventListener("click", handleClear);

  passwordInput.addEventListener("input", () => {
    if (passwordInput.value.length > MAX_PASSWORD_LENGTH) {
      passwordInput.value = passwordInput.value.slice(0, MAX_PASSWORD_LENGTH);
    }
    constructedPassword = passwordInput.value;
    const evaluation = PasswordValidator.evaluate(constructedPassword, getActiveRules());
    updateChecklist(evaluation, false);
  });

  passwordInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      handleSubmit();
    }
  });

  toggleVisibilityBtn.addEventListener("click", () => {
    const isHidden = passwordInput.type === "password";
    passwordInput.type = isHidden ? "text" : "password";
    toggleVisibilityBtn.textContent = isHidden ? "HIDE" : "SHOW";
    passwordInput.focus();
  });

  // Start on main menu
  showScreen("menu");
});
