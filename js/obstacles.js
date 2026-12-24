// Frame-rate-independent moving hazards used by the Level 2 arena.
class CyberObstacle {
  constructor({ type, x, y, minX, maxX, minY, maxY, width, height, speed, color, phase = 0, rangeX = 0, rangeY = 0 }) {
    this.type = type;
    this.x = x;
    this.y = y;
    this.minX = minX;
    this.maxX = maxX;
    this.minY = minY;
    this.maxY = maxY;
    this.width = width;
    this.height = height;
    this.speed = speed;
    this.color = color;
    this.phase = phase;
    this.rangeX = rangeX;
    this.rangeY = rangeY;
    this.direction = phase % 2 ? -1 : 1;
    this.angle = phase;
    this.baseX = x;
    this.baseY = y;
  }

  update(dt) {
    if (this.type === "horizontal") {
      this.x += this.speed * this.direction * dt;
      if (this.x < this.minX || this.x > this.maxX) {
        this.x = Math.max(this.minX, Math.min(this.maxX, this.x));
        this.direction *= -1;
      }
      return;
    }

    if (this.type === "vertical") {
      this.y += this.speed * this.direction * dt;
      if (this.y < this.minY || this.y > this.maxY) {
        this.y = Math.max(this.minY, Math.min(this.maxY, this.y));
        this.direction *= -1;
      }
      return;
    }

    this.angle += this.speed * dt;
    this.x = this.baseX + Math.cos(this.angle) * this.rangeX;
    this.y = this.baseY + Math.sin(this.angle * 1.35) * this.rangeY;
  }

  collidesCircle(x, y, radius) {
    if (this.type === "oscillating") {
      return Math.hypot(x - this.x, y - this.y) <= radius + this.width * 0.5;
    }
    const left = this.type === "vertical" ? this.x - this.width * 0.5 : this.x - this.width * 0.5;
    const right = left + this.width;
    const top = this.type === "vertical" ? this.y - this.height * 0.5 : this.y - this.height * 0.5;
    const bottom = top + this.height;
    const closestX = Math.max(left, Math.min(x, right));
    const closestY = Math.max(top, Math.min(y, bottom));
    return Math.hypot(x - closestX, y - closestY) <= radius;
  }

  separateCircle(player) {
    if (this.type === "oscillating") {
      let dx = player.x - this.x;
      let dy = player.y - this.y;
      let distance = Math.hypot(dx, dy) || 1;
      const minimum = player.radius + this.width * 0.5 + 2;
      player.x = this.x + (dx / distance) * minimum;
      player.y = this.y + (dy / distance) * minimum;
      return;
    }

    const halfWidth = this.width * 0.5;
    const halfHeight = this.height * 0.5;
    const overlapX = halfWidth + player.radius - Math.abs(player.x - this.x);
    const overlapY = halfHeight + player.radius - Math.abs(player.y - this.y);
    if (overlapX < overlapY) {
      player.x = this.x + Math.sign(player.x - this.x || 1) * (halfWidth + player.radius + 2);
    } else {
      player.y = this.y + Math.sign(player.y - this.y || 1) * (halfHeight + player.radius + 2);
    }
  }

  drawWarning(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = "#ffe08a";
    ctx.shadowColor = "#ffbe55";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5, 4);
    ctx.lineTo(-5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#39220a";
    ctx.font = '700 7px Consolas, "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", 0, 1);
    ctx.restore();
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 18;

    if (this.type === "horizontal") {
      const left = this.x - this.width * 0.5;
      const top = this.y - this.height * 0.5;
      const beam = ctx.createLinearGradient(left, top, left + this.width, top + this.height);
      beam.addColorStop(0, "rgba(255,70,139,.75)");
      beam.addColorStop(0.5, this.color);
      beam.addColorStop(1, "rgba(255,70,139,.75)");
      ctx.fillStyle = beam;
      ctx.fillRect(left, top, this.width, this.height);
      ctx.fillStyle = "#ffd9e6";
      ctx.fillRect(left + 5, this.y - 1, this.width - 10, 2);
      this.drawWarning(ctx, left - 9, this.y, 0);
      this.drawWarning(ctx, left + this.width + 9, this.y, Math.PI);
    } else if (this.type === "vertical") {
      const left = this.x - this.width * 0.5;
      const top = this.y - this.height * 0.5;
      const beam = ctx.createLinearGradient(left, top, left + this.width, top + this.height);
      beam.addColorStop(0, "rgba(69,126,255,.65)");
      beam.addColorStop(0.5, this.color);
      beam.addColorStop(1, "rgba(69,126,255,.65)");
      ctx.fillStyle = beam;
      ctx.fillRect(left, top, this.width, this.height);
      ctx.fillStyle = "#e1e7ff";
      ctx.fillRect(this.x - 1, top + 5, 2, this.height - 10);
      this.drawWarning(ctx, this.x, top - 9, -Math.PI / 2);
      this.drawWarning(ctx, this.x, top + this.height + 9, Math.PI / 2);
    } else {
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle * 1.8);
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, this.width * 0.5, 0.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.rotate(-this.angle * 3.6);
      ctx.strokeStyle = "rgba(255,224,138,.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.width * 0.35, 0, Math.PI * 1.4);
      ctx.stroke();
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(0, 0, this.width * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
