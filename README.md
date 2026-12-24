# Password Architect

Password Architect is a browser-based, cyber-security training game. Move Architect-01 through a neon construction zone, collect character fragments, and build passwords that satisfy the active security rules.

## Objective

Complete all six password challenges across two levels. Level 1 teaches password construction without a timer or hazards. Level 2 adds moving firewalls, three lives, a 60-second timer per challenge, and progressively harder rules.

## Features

- Main menu, instructions, mission briefings, pause, level results, victory, and game-over screens
- Canvas player movement with keyboard and touch controls
- Collectible uppercase, lowercase, number, and symbol fragments
- Password construction, direct typing, undo, clear, and submit controls
- Dynamic requirements checklist and live password-strength indicator
- Score rewards for required fragments, valid submissions, requirements, challenges, and levels
- Two levels with three challenges each
- Level 2 AABB collision detection, moving obstacles, lives, timer, and Easy / Medium / Hard progression
- Responsive HUD and no external image or sound assets

## Levels

### Level 1 — Training

Three untimed challenges introduce minimum length, uppercase and lowercase letters, numbers, and symbols in different combinations. There are no moving blockers.

### Level 2 — Firewall Run

Three advanced challenges require all four character types. The 60-second timer resets for each challenge. Difficulty advances from Easy to Medium to Hard, increasing blocker count and speed and tightening requirements. A blocker collision costs one life and five seconds. Losing all lives or running out of time ends the run.

## Technologies

- HTML5
- CSS3
- Vanilla JavaScript
- Canvas 2D

## Run locally

No package installation or build step is required.

1. Open this folder in Visual Studio Code.
2. Install the **Live Server** extension if it is not already installed.
3. Right-click `index.html` and choose **Open with Live Server**.
4. Play in the browser tab opened by VS Code.

The game can also be opened directly as `index.html` in a modern browser, though Live Server is the recommended workflow.

## How to play

1. Choose **Play Game**, review the briefing, then begin Level 1.
2. Move around the arena to collect fragments. Collected characters appear in the password console. You can also type in the console.
3. Follow the active security requirements. Green indicators show rules currently satisfied.
4. Use **Undo** or **Clear** to edit the password, then choose **Verify**. Invalid attempts identify missing rules; successful challenges advance automatically.
5. Finish all three Level 1 challenges to unlock Level 2. Complete all three Level 2 challenges to win the mission.
6. If Level 2 ends in failure, choose **Retry Level** to restart that level. **Play Again** on the victory screen starts a new game and resets the score.

## Controls

| Input | Action |
| --- | --- |
| `W`, `A`, `S`, `D` | Move Architect-01 |
| Arrow keys | Move Architect-01 |
| On-screen direction pad | Touch movement on small screens |
| Password console | Type or edit the constructed password |
| `Verify` | Submit the current password against active rules |
| `Undo` / `Clear` | Remove the last character / clear the password |
| `Pause` | Pause Level 2 gameplay and its timer |

## Scoring

- Required character fragment: **+10** (once per password position)
- Valid password submission: **+100**
- Satisfying all active rules: **+50**
- Completing a challenge: **+50**
- Completing a level: **+100**

Rewards are protected against repeat awards. The score is preserved when replaying a level and reset by **Play Again**.

## Project structure

```text
Password Architect/
├── index.html
├── README.md
├── css/
│   └── style.css
└── js/
    ├── main.js
    ├── obstacles.js
    └── collision.js
```