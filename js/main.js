/* =========================================================================
 * Password Architect (G0461) - Initial Playable Foundation
 * Separated into:
 *   1. PasswordValidator  (pure validation logic, no canvas/rendering)
 *   2. GameStateManager   (score, state machine, duplicate prevention)
 *   3. CyberCanvasRenderer (HTML5 Canvas 2D loop with requestAnimationFrame)
 *   4. AppController      (DOM wiring connecting validator, state & canvas)
 * ========================================================================= */

// -------------------------------------------------------------------------
// 1. Password Validation Logic (Separate from Rendering)
// -------------------------------------------------------------------------
const PasswordValidator = {
  requirements: [
    {
      id: "minLength",
      label: "minimum 6 characters",
      test: (password) => password.length >= 6,
    },
    {
      id: "uppercase",
      label: "at least one uppercase letter (A-Z)",
      test: (password) => /[A-Z]/.test(password),
    },
    {
      id: "lowercase",
      label: "at least one lowercase letter (a-z)",
      test: (password) => /[a-z]/.test(password),
    },
    {
      id: "number",
      label: "at least one number (0-9)",
      test: (password) => /[0-9]/.test(password),
    },
  ],

  evaluate(password) {
    const results = {};
    const missing = [];
    let passedCount = 0;

    for (const req of this.requirements) {
      const satisfied = req.test(password);
      results[req.id] = satisfied;
      if (satisfied) {
        passedCount += 1;
      } else {
        missing.push(req.label);
      }
    }

    const total = this.requirements.length;
    const isValid = passedCount === total;
    const strengthPercent = Math.round((passedCount / total) * 100);

    return {
      isValid,
      results,
      missing,
      passedCount,
      total,
      strengthPercent,
    };
  },

  formatErrorMessage(missingLabels) {
    if (missingLabels.length === 0) return "";
    return `Password invalid. Missing: ${missingLabels.join(", ")}.`;
  },
};

// -------------------------------------------------------------------------
// 2. Game State & Scoring Manager
// -------------------------------------------------------------------------
const GameStateManager = {
  BASE_POINTS: 100,
  BONUS_POINTS: 50,

  state: "initial", // "initial" | "playing" | "success" | "failure"
  score: 0,
  submittedPasswords: new Set(),

  startGame() {
    this.state = "playing";
  },

  submitPassword(rawPassword) {
    const password = rawPassword;
    const evaluation = PasswordValidator.evaluate(password);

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

    if (this.submittedPasswords.has(password)) {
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
    this.submittedPasswords.add(password);
    const pointsAwarded = this.BASE_POINTS + this.BONUS_POINTS;
    this.score += pointsAwarded;
    this.state = "success";

    return {
      status: "success",
      pointsAwarded,
      evaluation,
      message: `Access Verified! +${this.BASE_POINTS} pts valid password and +${this.BONUS_POINTS} pts full-requirements bonus (+${pointsAwarded} total).`,
    };
  },

  reset() {
    this.state = "initial";
    this.score = 0;
    this.submittedPasswords.clear();
  },
};

// -------------------------------------------------------------------------
// 3. HTML5 Canvas 2D Renderer
// -------------------------------------------------------------------------
class CyberCanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.time = 0;
    this.particles = [];
    this.burstParticles = [];
    this.strengthRatio = 0;
    this.visualState = "initial"; // "initial" | "playing" | "success" | "failure"
    this.pulseIntensity = 0;
    this.rafId = null;

    this.resize();
    this.initAmbientParticles();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
    const gradient = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      60,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.75
    );
    gradient.addColorStop(0, "#10183a");
    gradient.addColorStop(0.55, "#080d1f");
    gradient.addColorStop(1, "#04060e");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);

    const gridSize = 48;
    const offsetY = (this.time * 18) % gridSize;
    ctx.strokeStyle = "rgba(0, 229, 255, 0.065)";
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

  renderFrame() {
    this.time += 0.016;
    this.pulseIntensity *= 0.94;

    this.drawBackgroundGrid();
    this.drawSecurityCore();
    this.drawParticles();

    this.rafId = window.requestAnimationFrame(() => this.renderFrame());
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
    instructions: document.getElementById("instructionsScreen"),
    credits: document.getElementById("creditsScreen"),
    playing: document.getElementById("gameplayPanel"),
    complete: document.getElementById("completeScreen"),
  };

  // Menu & Navigation buttons
  const playGameBtn = document.getElementById("playGameBtn");
  const howToPlayBtn = document.getElementById("howToPlayBtn");
  const creditsBtn = document.getElementById("creditsBtn");
  const instructionsPlayBtn = document.getElementById("instructionsPlayBtn");
  const instructionsBackBtn = document.getElementById("instructionsBackBtn");
  const creditsBackBtn = document.getElementById("creditsBackBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const completeBackBtn = document.getElementById("completeBackBtn");
  const menuNavBtn = document.getElementById("menuNavBtn");
  const resetBtn = document.getElementById("resetBtn");
  const finalScoreValue = document.getElementById("finalScoreValue");

  const passwordInput = document.getElementById("passwordInput");
  const toggleVisibilityBtn = document.getElementById("toggleVisibilityBtn");
  const submitBtn = document.getElementById("submitBtn");
  const clearBtn = document.getElementById("clearBtn");

  const scorePanel = document.getElementById("scorePanel");
  const scoreValue = document.getElementById("scoreValue");
  const scorePopup = document.getElementById("scorePopup");
  const verifiedCount = document.getElementById("verifiedCount");
  const stateBadge = document.getElementById("stateBadge");
  const strengthFill = document.getElementById("strengthFill");
  const strengthLabel = document.getElementById("strengthLabel");
  const charCount = document.getElementById("charCount");
  const reqProgress = document.getElementById("reqProgress");
  const feedbackBanner = document.getElementById("feedbackBanner");
  const reqItems = Array.from(document.querySelectorAll(".req-item"));

  let displayedScore = 0;
  let scoreAnimId = null;
  let currentScreen = "menu";

  function showScreen(screenName) {
    currentScreen = screenName;
    for (const [key, element] of Object.entries(screens)) {
      if (element) {
        element.classList.toggle("hidden", key !== screenName);
      }
    }

    const inGameplay = screenName === "playing";
    menuNavBtn.classList.toggle("hidden", !inGameplay);
    resetBtn.classList.toggle("hidden", !inGameplay);

    if (screenName === "complete" && finalScoreValue) {
      finalScoreValue.textContent = `${GameStateManager.score}`;
    }

    renderer.setState(inGameplay ? "playing" : "initial");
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
      scoreValue.textContent = `${displayedScore}`;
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
  renderer.start();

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
    strengthLabel.textContent = `${evaluation.strengthPercent}%`;
    charCount.textContent = `${passwordInput.value.length}`;
    renderer.setStrength(evaluation.strengthPercent / 100);
  }

  function updateHud(pointsAwarded = 0) {
    animateScoreTo(GameStateManager.score, pointsAwarded);
    verifiedCount.textContent = `${GameStateManager.submittedPasswords.size}`;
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
    scoreValue.textContent = "0";
    verifiedCount.textContent = "0";
    passwordInput.value = "";
    passwordInput.type = "password";
    toggleVisibilityBtn.textContent = "SHOW";
    updateChecklist(PasswordValidator.evaluate(""), false);
    setFeedback(
      "Enter a password that meets all requirements, then click Submit.",
      "neutral",
      "READY",
      "state-playing"
    );
  }

  function handleStart() {
    resetGameplayVariables();
    GameStateManager.startGame();
    showScreen("playing");
    passwordInput.focus();
  }

  function handleSubmit() {
    if (currentScreen !== "playing") return;
    const result = GameStateManager.submitPassword(passwordInput.value);
    const highlightMissing = result.status === "invalid" || result.status === "empty";

    updateChecklist(result.evaluation, highlightMissing);
    updateHud(result.pointsAwarded);

    if (result.status === "success") {
      setFeedback(result.message, "success", "VERIFIED", "state-success");
      renderer.setState("success");
    } else if (result.status === "duplicate") {
      setFeedback(result.message, "warning", "DUPLICATE", "state-failure");
      renderer.setState("failure");
    } else {
      setFeedback(result.message, "error", "INVALID", "state-failure");
      renderer.setState("failure");
    }
  }

  function handleClear() {
    passwordInput.value = "";
    const emptyEval = PasswordValidator.evaluate("");
    updateChecklist(emptyEval, false);
    setFeedback(
      "Password cleared. Enter a new password to verify.",
      "neutral",
      "READY",
      "state-playing"
    );
    renderer.setState("playing");
    passwordInput.focus();
  }

  function handleBackToMenu() {
    showScreen("menu");
  }

  // Navigation event listeners
  playGameBtn.addEventListener("click", handleStart);
  instructionsPlayBtn.addEventListener("click", handleStart);
  playAgainBtn.addEventListener("click", handleStart);
  resetBtn.addEventListener("click", handleStart);

  howToPlayBtn.addEventListener("click", () => showScreen("instructions"));
  creditsBtn.addEventListener("click", () => showScreen("credits"));

  instructionsBackBtn.addEventListener("click", handleBackToMenu);
  creditsBackBtn.addEventListener("click", handleBackToMenu);
  completeBackBtn.addEventListener("click", handleBackToMenu);
  menuNavBtn.addEventListener("click", handleBackToMenu);

  submitBtn.addEventListener("click", handleSubmit);
  clearBtn.addEventListener("click", handleClear);

  passwordInput.addEventListener("input", () => {
    const evaluation = PasswordValidator.evaluate(passwordInput.value);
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
