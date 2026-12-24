// Axis-aligned rectangle collision helpers for the arena entities.
class CollisionSystem {
  static boundsForCircle(entity) {
    const radius = entity.radius || 0;
    return { left: entity.x - radius, right: entity.x + radius, top: entity.y - radius, bottom: entity.y + radius };
  }

  static intersectsAabb(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  static playerObstacle(player, obstacles) {
    const playerBounds = this.boundsForCircle(player);
    return obstacles.find((obstacle) => this.intersectsAabb(playerBounds, obstacle.getBounds()));
  }

  static playerCollectibles(player, collectibles) {
    const playerBounds = this.boundsForCircle(player);
    return collectibles.filter((token) => !token.collected
      && this.intersectsAabb(playerBounds, this.boundsForCircle(token)));
  }

  static resolvePlayerObstacle(player, obstacle) {
    const bounds = obstacle.getBounds();
    const playerBounds = this.boundsForCircle(player);
    const overlapLeft = playerBounds.right - bounds.left;
    const overlapRight = bounds.right - playerBounds.left;
    const overlapTop = playerBounds.bottom - bounds.top;
    const overlapBottom = bounds.bottom - playerBounds.top;
    const pushX = Math.min(overlapLeft, overlapRight);
    const pushY = Math.min(overlapTop, overlapBottom);

    if (pushX < pushY) {
      player.x += overlapLeft < overlapRight ? -pushX - 1 : pushX + 1;
      player.vx *= -0.55;
    } else {
      player.y += overlapTop < overlapBottom ? -pushY - 1 : pushY + 1;
      player.vy *= -0.55;
    }
  }
}
