"use strict";

/* ==========================================
   FITSTREAK — APPLICATION LOGIC
========================================== */

const $ = id => document.getElementById(id);

const STORAGE_KEY = "fitstreak-v1";
const TIMER_KEY = "fitstreak-timer-v2";
const BADGE_KEY = "fitstreak-new-badges";

const activities = {
  Walking:  { icon: "🚶", color: "#1DA766" },
  Cycling:  { icon: "🚴", color: "#A2E635" },
  Running:  { icon: "🏃", color: "#FF9D48" },
  Sports:   { icon: "⚽", color: "#5096F3" },
  Yoga:     { icon: "🧘", color: "#B68AF4" },
  Swimming: { icon: "🏊", color: "#20B9C4" },
  Dancing:  { icon: "💃", color: "#EE7CA8" },
  Workout:  { icon: "🏋️", color: "#EFB623" },
  Other:    { icon: "⚡", color: "#82998C" }
};

const energyFaces = ["😩", "😕", "😐", "🙂", "🤩"];

const pageFile =
  location.pathname.split("/").pop() || "index.html";

const page =
  ({
    "analytics.html": "analytics",
    "achievements.html": "achievements",
    "history.html": "history",
    "timer.html": "timer"
  })[pageFile] || "dashboard";

const pages = [
  ["dashboard", "index.html", "Dashboard"],
  ["analytics", "analytics.html", "Analytics"],
  ["achievements", "achievements.html", "Awards"],
  ["history", "history.html", "History"],
  ["timer", "timer.html", "Timer"]
];

let entries = [];
let goal = 300;
let editingId = null;
let deletingId = null;
let badgeTab = "all";
let timerLogging = false;
let storageReady = true;
let newBadges = [];

const filters = {
  query: "",
  category: "",
  from: "",
  to: ""
};

/* ==========================================
   SVG ICONS
========================================== */

const iconPaths = {
  dashboard: `
    <rect x="3" y="3" width="7" height="7" rx="2"/>
    <rect x="14" y="3" width="7" height="7" rx="2"/>
    <rect x="3" y="14" width="7" height="7" rx="2"/>
    <rect x="14" y="14" width="7" height="7" rx="2"/>
  `,

  analytics: `
    <path d="M4 20V10M12 20V4M20 20V8"/>
    <path d="M2 20H22"/>
  `,

  achievements: `
    <path d="M7 3H17V10A5 5 0 0 1 7 10Z"/>
    <path d="M7 5H3V8A4 4 0 0 0 7 12"/>
    <path d="M17 5H21V8A4 4 0 0 1 17 12"/>
    <path d="M12 15V20M7 21H17"/>
  `,

  history: `
    <path d="M3 11A9 9 0 1 1 5 18"/>
    <path d="M3 5V11H9M12 7V12L16 14"/>
  `,

  timer: `
    <circle cx="12" cy="14" r="8"/>
    <path d="M9 2H15M12 2V6M12 10V14L15 16"/>
  `,

  calendar: `
    <rect x="3" y="5" width="18" height="16" rx="3"/>
    <path d="M7 3V7M17 3V7M3 10H21"/>
  `,

  plus: `
    <path d="M12 5V19M5 12H19"/>
  `,

  bolt: `
    <path fill="currentColor"
      d="M14 2L4 14H11L10 22L20 10H13Z"/>
  `,

  arrow: `
    <path d="M5 12H19M13 6L19 12L13 18"/>
  `
};

function icon(name, size = 20) {
  return `
    <svg width="${size}"
         height="${size}"
         viewBox="0 0 24 24"
         fill="none"
         stroke="currentColor"
         stroke-width="2"
         stroke-linecap="round"
         stroke-linejoin="round"
         aria-hidden="true">
      ${iconPaths[name] || ""}
    </svg>
  `;
}

/* ==========================================
   DATE HELPERS
========================================== */

function dateKey(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function dayOffset(offset) {
  const date = new Date();

  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);

  return dateKey(date);
}

function parseDate(value) {
  const [year, month, day] = value.split("-").map(Number);

  const date = new Date(0);

  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, month - 1, day);

  return date;
}

function validDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = parseDate(value);

  return (
    Number.isFinite(date.getTime()) &&
    value >= "0001-01-01" &&
    value <= dateKey() &&
    dateKey(date) === value
  );
}

function formattedDate(value) {
  return parseDate(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function lastSevenDates() {
  return Array.from(
    { length: 7 },
    (_, index) => dayOffset(index - 6)
  );
}

function weeklyEntries(list = entries) {
  return list.filter(entry =>
    entry.date >= dayOffset(-6) &&
    entry.date <= dateKey()
  );
}

function sumMinutes(list) {
  return list.reduce(
    (total, entry) => total + entry.minutes,
    0
  );
}

function uniqueId() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* ==========================================
   STORAGE
========================================== */

function validEntry(entry) {
  return (
    entry &&
    typeof entry.id === "string" &&
    validDate(entry.date) &&
    typeof entry.activity === "string" &&
    Object.hasOwn(activities, entry.activity) &&
    Number.isInteger(entry.minutes) &&
    entry.minutes >= 1 &&
    entry.minutes <= 1440 &&
    Number.isInteger(entry.energy) &&
    entry.energy >= 1 &&
    entry.energy <= 5
  );
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      entries = [];
      goal = 300;
      storageReady = true;
      return;
    }

    const saved = JSON.parse(raw);

    if (
      !Array.isArray(saved.entries) ||
      !saved.entries.every(validEntry)
    ) {
      throw new Error("Invalid activity data");
    }

    entries = saved.entries;

    goal =
      Number.isInteger(saved.goal) &&
      saved.goal > 0 &&
      saved.goal <= 10080
        ? saved.goal
        : 300;

    storageReady = true;

  } catch {
    storageReady = false;

    notify(
      "Storage unavailable",
      "Check browser storage permissions or saved activity data.",
      "⚠️"
    );
  }
}

function saveData(nextEntries, nextGoal = goal) {
  if (!storageReady) {
    notify(
      "Unable to save",
      "Your existing browser data could not be loaded safely.",
      "⚠️"
    );

    return false;
  }

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        entries: nextEntries,
        goal: nextGoal
      })
    );

    entries = nextEntries;
    goal = nextGoal;

    return true;

  } catch {
    notify(
      "Unable to save",
      "Please enable browser storage.",
      "⚠️"
    );

    return false;
  }
}

/* ==========================================
   FITNESS STATISTICS
========================================== */

function currentStreak(list = entries) {
  const dates = new Set(list.map(entry => entry.date));

  let current = dates.has(dateKey()) ? 0 : -1;
  let count = 0;

  while (dates.has(dayOffset(current))) {
    count++;
    current--;
  }

  return count;
}

function statistics(list = entries, target = goal) {
  const week = weeklyEntries(list);
  const total = sumMinutes(week);

  const activeDays = new Set(
    week.map(entry => entry.date)
  ).size;

  const averageEnergy = week.length
    ? (
        week.reduce(
          (sum, entry) => sum + entry.energy,
          0
        ) / week.length
      ).toFixed(1)
    : "—";

  const percentage = Math.floor(total / target * 100);

  return {
    week,
    total,
    activeDays,
    averageEnergy,
    percentage,
    progress: Math.min(100, percentage),
    remaining: Math.max(0, target - total),
    streak: currentStreak(list),
    lifetime: sumMinutes(list),
    totalEntries: list.length
  };
}

/* ==========================================
   ACHIEVEMENT SYSTEM
========================================== */

function achievementData(list = entries, target = goal) {
  const stats = statistics(list, target);

  const activityTypes = new Set(
    list.map(entry => entry.activity)
  ).size;

  const highEnergy = list.filter(
    entry => entry.energy === 5
  ).length;

  const walking = sumMinutes(
    list.filter(entry => entry.activity === "Walking")
  );

  const cycling = sumMinutes(
    list.filter(entry => entry.activity === "Cycling")
  );

  const badges = [
    {
      id: "first",
      icon: "🌱",
      title: "First Step",
      description: "Log your first activity.",
      current: stats.totalEntries,
      target: 1,
      category: "Starter"
    },
    {
      id: "spark",
      icon: "⚡",
      title: "Energy Spark",
      description: "Complete 30 active minutes this week.",
      current: stats.total,
      target: 30,
      category: "Weekly"
    },
    {
      id: "fire",
      icon: "🔥",
      title: "On Fire",
      description: "Build a three-day activity streak.",
      current: stats.streak,
      target: 3,
      category: "Streak"
    },
    {
      id: "century",
      icon: "💯",
      title: "Century Club",
      description: "Reach 100 active minutes this week.",
      current: stats.total,
      target: 100,
      category: "Weekly"
    },
    {
      id: "explorer",
      icon: "🧭",
      title: "Explorer",
      description: "Try four different activity types.",
      current: activityTypes,
      target: 4,
      category: "Variety"
    },
    {
      id: "walker",
      icon: "👟",
      title: "Trail Blazer",
      description: "Record 100 minutes of walking.",
      current: walking,
      target: 100,
      category: "Walking"
    },
    {
      id: "cyclist",
      icon: "🚴",
      title: "Pedal Power",
      description: "Record 100 minutes of cycling.",
      current: cycling,
      target: 100,
      category: "Cycling"
    },
    {
      id: "energy",
      icon: "🌟",
      title: "Good Vibes",
      description: "Log five activities with 5/5 energy.",
      current: highEnergy,
      target: 5,
      category: "Energy"
    },
    {
      id: "week",
      icon: "🗓️",
      title: "Consistency",
      description: "Be active on all seven days.",
      current: stats.activeDays,
      target: 7,
      category: "Weekly"
    },
    {
      id: "champion",
      icon: "🏆",
      title: "Goal Crusher",
      description: "Complete your weekly minutes goal.",
      current: stats.total,
      target,
      category: "Champion"
    },
    {
      id: "dedicated",
      icon: "💎",
      title: "Dedicated",
      description: "Record 25 activities in your history.",
      current: stats.totalEntries,
      target: 25,
      category: "Milestone"
    },
    {
      id: "legend",
      icon: "👑",
      title: "FitStreak Legend",
      description: "Reach 1,000 lifetime active minutes.",
      current: stats.lifetime,
      target: 1000,
      category: "Legendary"
    }
  ];

  return badges.map(badge => ({
    ...badge,
    earned: badge.current >= badge.target,
    progress: Math.min(
      100,
      Math.floor(badge.current / badge.target * 100)
    )
  }));
}

function rememberBadges(ids) {
  try {
    const previous = JSON.parse(
      sessionStorage.getItem(BADGE_KEY) || "[]"
    );

    sessionStorage.setItem(
      BADGE_KEY,
      JSON.stringify([...new Set([...previous, ...ids])])
    );
  } catch {
    // Animations still work without session storage.
  }
}

function readNewBadges() {
  try {
    newBadges = JSON.parse(
      sessionStorage.getItem(BADGE_KEY) || "[]"
    );

    sessionStorage.removeItem(BADGE_KEY);
  } catch {
    newBadges = [];
  }
}

function checkRewards(previousBadges) {
  const currentBadges = achievementData();

  const unlocked = currentBadges.filter(badge =>
    badge.earned &&
    !previousBadges.find(
      previous =>
        previous.id === badge.id &&
        previous.earned
    )
  );

  if (!unlocked.length) return false;

  const ids = unlocked.map(badge => badge.id);

  newBadges = ids;

  if (page !== "achievements") {
    rememberBadges(ids);
  }

  const champion = unlocked.find(
    badge => badge.id === "champion"
  );

  celebrate(champion ? 120 : 60);

  const featured = champion || unlocked[0];

  notify(
    champion ? "Weekly goal achieved!" : "Achievement unlocked!",
    `${featured.title}${
      unlocked.length > 1
        ? ` + ${unlocked.length - 1} more badges`
        : ""
    }. View your achievements!`,
    featured.icon,
    true
  );

  return true;
}

/* ==========================================
   NOTIFICATIONS AND PARTICLES
========================================== */

function notify(title, message, emoji = "✅", reward = false) {
  const box = document.createElement(reward ? "a" : "div");

  box.className =
    "notification" + (reward ? " reward" : "");

  if (reward) {
    box.href = "achievements.html";
  }

  const symbol = document.createElement("div");
  symbol.className = "notification-icon";
  symbol.textContent = emoji;

  const text = document.createElement("div");

  const heading = document.createElement("strong");
  heading.textContent = title;

  const description = document.createElement("p");
  description.textContent = message;

  text.append(heading, description);
  box.append(symbol, text);

  $("notifications").appendChild(box);

  setTimeout(() => {
    box.classList.add("leaving");

    setTimeout(() => box.remove(), 350);
  }, reward ? 5500 : 3500);
}

function celebrate(amount = 70) {
  if (
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const colors = [
    "#B6FA38",
    "#16A365",
    "#FFB92E",
    "#70E5B5",
    "#FFFFFF",
    "#F1D45A"
  ];

  for (let index = 0; index < amount; index++) {
    const particle = document.createElement("div");

    particle.className = "confetti";

    particle.style.left = `${Math.random() * 100}%`;

    particle.style.background =
      colors[Math.floor(Math.random() * colors.length)];

    particle.style.setProperty(
      "--duration",
      `${2.4 + Math.random() * 2}s`
    );

    particle.style.setProperty(
      "--delay",
      `${Math.random() * .7}s`
    );

    particle.style.setProperty(
      "--drift",
      `${Math.random() * 180 - 90}px`
    );

    particle.style.borderRadius =
      Math.random() > .5 ? "50%" : "3px";

    $("celebration").appendChild(particle);

    setTimeout(() => particle.remove(), 5500);
  }
}

function animateCounters() {
  const reducedMotion =
    matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll("[data-counter]").forEach(element => {
    const target = Number(element.dataset.counter);

    if (reducedMotion) {
      element.textContent = target;
      return;
    }

    const start = performance.now();

    function update(now) {
      const progress = Math.min((now - start) / 850, 1);

      const easing = 1 - Math.pow(1 - progress, 3);

      element.textContent = Math.round(target * easing);

      if (progress < 1 && element.isConnected) {
        requestAnimationFrame(update);
      }
    }

    requestAnimationFrame(update);
  });
}

/* ==========================================
   SHARED NAVIGATION
========================================== */

function navigation() {
  return `
    <header class="site-header">
      <div class="navbar">

        <a class="logo" href="index.html">
          <div class="logo-mark">
            ${icon("bolt", 27)}
          </div>

          <div>Fit<em>Streak</em></div>
        </a>

        <nav class="nav-links" aria-label="Main navigation">
          ${pages.map(([id, file, label]) => `
            <a class="nav-link ${page === id ? "active" : ""}"
               href="${file}"
               ${page === id ? 'aria-current="page"' : ""}>
              ${icon(id)}
              <span>${label}</span>
            </a>
          `).join("")}
        </nav>

        <button class="btn btn-primary"
                data-action="add">
          ${icon("plus", 19)}
          Log Activity
        </button>

      </div>
    </header>
  `;
}

function pageHeading(title, description) {
  return `
    <div class="page-heading">
      <div>
        <h1>${title}</h1>
        <p>${description}</p>
      </div>

      <div class="date-chip">
        ${icon("calendar", 18)}

        ${new Date().toLocaleDateString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long"
        })}
      </div>
    </div>
  `;
}

function progressBar(value, label = "Progress") {
  return `
    <div class="track"
         role="progressbar"
         aria-label="${label}"
         aria-valuemin="0"
         aria-valuemax="100"
         aria-valuenow="${value}">
      <div class="fill"
           style="--value:${value}%"></div>
    </div>
  `;
}

/* ==========================================
   DASHBOARD PAGE
========================================== */

function dashboardPage() {
  const stats = statistics();

  const message =
    stats.total >= goal
      ? "You crushed<br><span>your goal!</span>"
      : stats.percentage >= 75
        ? "Almost there.<br><span>Keep moving.</span>"
        : stats.total > 0
          ? "Every move<br><span>counts.</span>"
          : "Small steps.<br><span>Big changes.</span>";

  const description =
    stats.total >= goal
      ? "You've reached your weekly target. Celebrate your progress!"
      : stats.total > 0
        ? "Your consistency is building. Keep making time for movement."
        : "Start your fitness journey with an activity you enjoy.";

  const offset =
    565.49 - stats.progress / 100 * 565.49;

  return `
    ${pageHeading(
      "Ready to move? 👋",
      "Here's your fitness overview for the last seven days."
    )}

    <section class="hero">

      <div class="hero-copy">

        <div class="hero-label">
          ${icon("bolt", 16)}
          WEEKLY CHALLENGE
        </div>

        <h2>${message}</h2>

        <p>${description}</p>

        <div class="hero-progress">

          <div class="progress-text">
            <strong>${stats.total} active minutes</strong>
            <span>Goal: ${goal} min</span>
          </div>

          ${progressBar(stats.progress, "Weekly goal")}

        </div>

        <div class="hero-buttons">
          <button class="btn btn-primary"
                  data-action="add">
            ${icon("plus", 18)}
            Log Activity
          </button>

          <button class="btn btn-glass"
                  data-action="goal">
            Edit Goal
          </button>
        </div>

      </div>

      <div class="ring-wrap">

        <svg class="ring-svg"
             viewBox="0 0 220 220"
             aria-hidden="true">

          <circle class="ring-bg"
                  cx="110" cy="110" r="90"/>

          <circle class="ring-progress"
                  cx="110" cy="110" r="90"
                  style="--offset:${offset}"/>

        </svg>

        <div class="ring-center">

          <strong>
            <span data-counter="${stats.percentage}">0</span>%
          </strong>

          <small>of weekly goal</small>
        </div>

        <div class="floating-bolt">
          ${icon("bolt", 32)}
        </div>

      </div>
    </section>

    ${statCards(stats)}

    ${smartAlerts(stats)}

    <div class="grid-2 section-gap">
      ${weeklyChart(stats.week)}
      ${insightsCard(stats)}
    </div>

    <div class="card section-gap">

      <div class="card-header">
        <div>
          <h2 class="card-title">Your achievements 🏆</h2>
          <p class="subtitle">
            Small victories are worth celebrating.
          </p>
        </div>

        <a href="achievements.html" class="text-link">
          View all ${icon("arrow", 16)}
        </a>
      </div>

      <div class="badge-grid">

        ${achievementData()
          .sort((a, b) =>
            Number(b.earned) - Number(a.earned) ||
            b.progress - a.progress
          )
          .slice(0, 4)
          .map(badgeCard)
          .join("")}

      </div>
    </div>

    <div class="card section-gap">
      <div class="card-header">
        <div>
          <h2 class="card-title">Explore FitStreak</h2>

          <p class="subtitle">
            Preview the dashboard using fictional activity data.
          </p>
        </div>

        <button class="btn btn-soft"
                data-action="demo">
          ${
            entries.some(entry => entry.demo)
              ? "Remove demo data"
              : "✨ Load demo data"
          }
        </button>
      </div>
    </div>
  `;
}

function statCards(stats) {
  const values = [
    ["⚡", stats.total, "min", "Active minutes", ""],
    ["📅", stats.activeDays, "/ 7", "Active days", "blue"],
    ["🔥", stats.streak, "days", "Current streak", "orange fire"],
    ["😊", stats.averageEnergy, "/ 5", "Average energy", "yellow"]
  ];

  return `
    <section class="stats-grid">
      ${values.map(([symbol, value, unit, label, color]) => `
        <article class="card stat-card">

          <div class="stat-top">
            <div class="stat-icon ${color}">
              ${symbol}
            </div>
          </div>

          <div class="stat-number">

            ${
              typeof value === "number"
                ? `<strong data-counter="${value}">0</strong>`
                : `<strong>${value}</strong>`
            }

            <small>${unit}</small>
          </div>

          <p class="stat-label">${label}</p>

        </article>
      `).join("")}
    </section>
  `;
}

function smartAlerts(stats) {
  const recent = entries.some(entry =>
    entry.date >= dayOffset(-2) &&
    entry.date <= dateKey()
  );

  const today = entries.some(
    entry => entry.date === dateKey()
  );

  const goalMessage = stats.remaining > 0
    ? `You’re <strong>${stats.remaining} minutes</strong>
       short of this week’s goal.`
    : `<strong>Goal completed!</strong>
       You've reached ${stats.total} active minutes.`;

  const movementMessage = !recent
    ? "No activity logged for 3 days. Time to move!"
    : today
      ? "<strong>Great work!</strong> You've been active today."
      : "A little movement today can help keep your routine going.";

  return `
    <section class="alerts" aria-live="polite">

      <div class="alert">
        <div class="alert-icon">
          ${stats.remaining ? "🎯" : "🏆"}
        </div>

        <div>${goalMessage}</div>
      </div>

      <div class="alert ${today ? "" : "warning"}">
        <div class="alert-icon">
          ${today ? "💚" : "⏰"}
        </div>

        <div>${movementMessage}</div>
      </div>

    </section>
  `;
}

/* ==========================================
   ANALYTICS
========================================== */

function weeklyChart(week) {
  const dates = lastSevenDates();

  const totals = dates.map(date =>
    sumMinutes(
      week.filter(entry => entry.date === date)
    )
  );

  const maximum = Math.max(
    40,
    Math.ceil(Math.max(...totals) * 1.2 / 20) * 20
  );

  return `
    <article class="card">

      <div class="card-header">
        <div>
          <h2 class="card-title">Activity overview</h2>
          <p class="subtitle">Minutes of movement per day</p>
        </div>

        <span class="pill">Last 7 days</span>
      </div>

      <div class="chart">

        <div class="chart-axis">
          ${Array.from(
            { length: 5 },
            (_, index) =>
              `<span>${maximum - maximum / 4 * index}</span>`
          ).join("")}
        </div>

        <div class="chart-bars">

          ${dates.map((date, index) => {
            const value = totals[index];

            const weekday = parseDate(date)
              .toLocaleDateString("en-GB", {
                weekday: "short"
              });

            return `
              <div class="bar-column"
                   aria-label="${formattedDate(date)}: ${value} minutes">

                <div class="bar-space">

                  <div class="bar ${index === 6 ? "today" : ""}"
                       style="
                         --height:${value / maximum * 100}%;
                         --delay:${index * .08}s;
                       "
                       title="${value} minutes">

                    <span>${value}</span>

                  </div>
                </div>

                <div class="bar-day">
                  ${index === 6 ? "Today" : weekday}
                </div>

              </div>
            `;
          }).join("")}

        </div>

      </div>
    </article>
  `;
}

function groupedActivities(week) {
  const groups = {};

  week.forEach(entry => {
    groups[entry.activity] =
      (groups[entry.activity] || 0) + entry.minutes;
  });

  return Object.entries(groups)
    .sort((a, b) => b[1] - a[1]);
}

function activityBreakdown(stats) {
  const groups = groupedActivities(stats.week);

  let position = 0;

  const segments = groups.map(([activity, minutes]) => {
    const end =
      position + minutes / stats.total * 100;

    const value =
      `${activities[activity].color} ${position}% ${end}%`;

    position = end;

    return value;
  });

  const background = stats.total > 0
    ? `conic-gradient(${segments.join(",")})`
    : "#EAF1EB";

  return `
    <article class="card">

      <div class="card-header">
        <div>
          <h2 class="card-title">Activity breakdown</h2>
          <p class="subtitle">Minutes by activity type</p>
        </div>

        <span class="pill">Last 7 days</span>
      </div>

      <div class="donut-layout">

        <div class="donut"
             style="background:${background}">

          <div class="donut-inner">
            <strong data-counter="${stats.total}">0</strong>
            <small>Total minutes</small>
          </div>

        </div>

        <div class="legend">

          ${
            groups.length
              ? groups.map(([activity, minutes]) => `
                <div class="legend-row">

                  <span class="legend-dot"
                        style="background:${activities[activity].color}">
                  </span>

                  <span>${activity}</span>

                  <strong>${minutes} min</strong>

                </div>
              `).join("")
              : `<p class="subtitle">
                   Log some activities to see your breakdown.
                 </p>`
          }

        </div>

      </div>
    </article>
  `;
}

function insightsCard(stats) {
  const groups = groupedActivities(stats.week);

  const daily = lastSevenDates().map(date => ({
    date,
    minutes: sumMinutes(
      stats.week.filter(entry => entry.date === date)
    )
  }));

  const best = [...daily].sort(
    (a, b) => b.minutes - a.minutes
  )[0];

  const insights = [
    [
      "🏅",
      "Most active day",
      best.minutes
        ? `${formattedDate(best.date)} — ${best.minutes} minutes`
        : "Start logging to discover your best day."
    ],
    [
      "💚",
      "Favourite activity",
      groups.length
        ? `${groups[0][0]} — ${groups[0][1]} minutes this week`
        : "Your favourite activity will appear here."
    ],
    [
      "📈",
      "Daily average",
      `${(stats.total / 7).toFixed(1)} active minutes per day`
    ],
    [
      "🎯",
      "Next challenge",
      stats.remaining
        ? `${stats.remaining} more minutes to reach your current goal.`
        : "You've completed your weekly goal. Great consistency!"
    ]
  ];

  return `
    <article class="card">

      <div class="card-header">
        <div>
          <h2 class="card-title">Personal insights</h2>
          <p class="subtitle">Based on your recent activity</p>
        </div>

        <span class="pill">Smart tips</span>
      </div>

      ${insights.map(([symbol, title, description]) => `
        <div class="insight">
          <div class="insight-icon">${symbol}</div>
          <div>
            <h3>${title}</h3>
            <p>${description}</p>
          </div>
        </div>
      `).join("")}

    </article>
  `;
}

function analyticsPage() {
  const stats = statistics();

  return `
    ${pageHeading(
      "Your analytics 📊",
      "Understand your movement patterns and track your progress."
    )}

    ${statCards(stats)}

    <section class="grid-2 section-gap">

      ${weeklyChart(stats.week)}
      ${activityBreakdown(stats)}

    </section>

    <section class="equal-grid section-gap">

      ${insightsCard(stats)}

      <article class="card">

        <div class="card-header">
          <div>
            <h2 class="card-title">Weekly performance</h2>
            <p class="subtitle">
              Your progress across different fitness metrics
            </p>
          </div>
        </div>

        ${[
          ["Weekly target", stats.progress,
            `${stats.total} / ${goal} min`],

          ["Active days",
            Math.round(stats.activeDays / 7 * 100),
            `${stats.activeDays} / 7 days`],

          ["Energy rating",
            stats.averageEnergy === "—"
              ? 0
              : Math.round(Number(stats.averageEnergy) / 5 * 100),
            `${stats.averageEnergy} / 5`]
        ].map(([label, progress, value]) => `
          <div style="margin-bottom:30px">

            <div class="badge-footer">
              <span>${label}</span>
              <strong>${value}</strong>
            </div>

            ${progressBar(progress, label)}

          </div>
        `).join("")}

        <button class="btn btn-dark"
                data-action="goal">
          Update weekly goal
        </button>

      </article>
    </section>

    ${smartAlerts(stats)}
  `;
}

/* ==========================================
   ACHIEVEMENT PAGE
========================================== */

function badgeCard(badge, index = 0) {
  const highlight =
    badge.earned && newBadges.includes(badge.id);

  return `
    <article
      class="badge-card
             ${badge.earned ? "earned" : ""}
             ${highlight ? "highlight" : ""}"

      style="--delay:${index * .055}s">

      <div class="badge-status">

        <span>${badge.category}</span>

        <span>
          ${badge.earned ? "✓ Earned" : "🔒"}
        </span>

      </div>

      <div class="badge-medal">
        ${badge.icon}
      </div>

      <h3>${badge.title}</h3>

      <p>${badge.description}</p>

      <div class="badge-footer">

        <span>
          ${Math.min(badge.current, badge.target)}
          / ${badge.target}
        </span>

        <span>
          ${badge.progress}%
        </span>

      </div>

      ${progressBar(badge.progress, badge.title)}

    </article>
  `;
}

function achievementsPage() {
  const badges = achievementData();

  const earned = badges.filter(
    badge => badge.earned
  ).length;

  const completion = Math.round(
    earned / badges.length * 100
  );

  return `
    ${pageHeading(
      "Achievements 🏆",
      "Turn your everyday movement into extraordinary milestones."
    )}

    <section class="achievement-hero">

      <div style="flex:1;max-width:580px;width:100%">

        <div class="hero-label">
          ${icon("achievements", 17)}
          YOUR TROPHY ROOM
        </div>

        <h2>
          <span data-counter="${earned}">0</span>
          of ${badges.length} unlocked
        </h2>

        <p>
          ${
            earned === badges.length
              ? "Incredible! You've completed every challenge."
              : "Keep moving, stay consistent and collect every badge."
          }
        </p>

        ${progressBar(completion, "Achievement completion")}

      </div>

      <div class="big-trophy">🏆</div>

    </section>

    <div class="tabs"
         role="group"
         aria-label="Filter achievements">

      ${[
        ["all", `All (${badges.length})`],
        ["earned", `Earned (${earned})`],
        ["locked", `Locked (${badges.length - earned})`]
      ].map(([id, text]) => `
        <button class="tab ${badgeTab === id ? "active" : ""}"
                data-tab="${id}"
                aria-pressed="${badgeTab === id}">
          ${text}
        </button>
      `).join("")}

    </div>

    <section class="badge-grid" id="badgeGrid">
      ${filteredBadgeCards()}
    </section>

    <div class="card section-gap">
      <h2 class="card-title">How achievements work</h2>

      <p class="subtitle">
        Badges are calculated from your saved activities.
        Weekly badges and active streaks update as time passes.
        Editing or removing qualifying activities can also change
        your achievement status.
      </p>
    </div>
  `;
}

function filteredBadgeCards() {
  const badges = achievementData().filter(badge =>
    badgeTab === "all" ||
    (badgeTab === "earned" && badge.earned) ||
    (badgeTab === "locked" && !badge.earned)
  );

  return badges.length
    ? badges.map(badgeCard).join("")
    : `
      <div class="card empty">
        <div class="empty-icon">
          ${badgeTab === "earned" ? "🌱" : "🏆"}
        </div>

        <h3>
          ${
            badgeTab === "earned"
              ? "Your first badge is waiting!"
              : "All achievements unlocked!"
          }
        </h3>

        <button class="btn btn-primary"
                data-action="add">
          Log activity
        </button>
      </div>
    `;
}

/* ==========================================
   HISTORY PAGE
========================================== */

function activityOptions() {
  return Object.entries(activities)
    .map(([name, info]) => `
      <option value="${name}">
        ${info.icon} ${name}
      </option>
    `).join("");
}

function historyPage() {
  return `
    ${pageHeading(
      "Activity history 📋",
      "Every activity, every minute and every milestone."
    )}

    <section class="card">

      <div class="card-header">

        <div>
          <h2 class="card-title">Saved activities</h2>
          <p class="subtitle" id="recordCount"></p>
        </div>

        <button class="btn btn-soft"
                data-action="demo">
          ${
            entries.some(entry => entry.demo)
              ? "Remove demo data"
              : "✨ Load demo data"
          }
        </button>

      </div>

      <div class="filters">

        <div>
          <label for="searchInput">Search</label>
          <input id="searchInput"
                 placeholder="Search activities…">
        </div>

        <div>
          <label for="categoryFilter">Activity</label>

          <select id="categoryFilter">
            <option value="">All activities</option>
            ${activityOptions()}
          </select>
        </div>

        <div>
          <label for="fromDate">From</label>

          <input type="date"
                 id="fromDate"
                 max="${dateKey()}">
        </div>

        <div>
          <label for="toDate">To</label>

          <input type="date"
                 id="toDate"
                 max="${dateKey()}">
        </div>

        <button class="btn btn-soft"
                data-action="clear">
          Clear
        </button>

      </div>

      <p class="error" id="filterError" role="alert"></p>

      <table id="historyTable">

        <thead>
          <tr>
            <th>Activity</th>
            <th>Date</th>
            <th>Duration</th>
            <th>Energy after</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody id="historyRows"></tbody>

      </table>

      <div id="emptyHistory" class="empty" hidden></div>

    </section>
  `;
}

function setupHistory() {
  if (!$("historyRows")) return;

  const inputs = {
    searchInput: "query",
    categoryFilter: "category",
    fromDate: "from",
    toDate: "to"
  };

  Object.entries(inputs).forEach(([id, key]) => {
    $(id).value = filters[key];

    $(id).addEventListener("input", event => {
      filters[key] = event.target.value;
      renderHistoryRows();
    });
  });

  renderHistoryRows();
}

function renderHistoryRows() {
  const query = filters.query.trim().toLowerCase();

  const invalidRange =
    filters.from &&
    filters.to &&
    filters.from > filters.to;

  $("filterError").textContent = invalidRange
    ? "The start date cannot be after the end date."
    : "";

  const filtered = entries
    .filter(entry => {
      const searchText =
        `${entry.activity} ${entry.date}
         ${formattedDate(entry.date)}
         ${entry.minutes} ${entry.energy}`.toLowerCase();

      return (
        !invalidRange &&
        (!query || searchText.includes(query)) &&
        (!filters.category ||
          entry.activity === filters.category) &&
        (!filters.from || entry.date >= filters.from) &&
        (!filters.to || entry.date <= filters.to)
      );
    })
    .sort((a, b) =>
      b.date.localeCompare(a.date) ||
      (b.created || 0) - (a.created || 0)
    );

  $("recordCount").textContent =
    `Showing ${filtered.length} of ${entries.length} activities`;

  $("historyTable").hidden = !filtered.length;
  $("emptyHistory").hidden = Boolean(filtered.length);

  $("historyRows").replaceChildren();

  if (!filtered.length) {
    $("emptyHistory").innerHTML = entries.length
      ? `
        <div class="empty-icon">🔍</div>
        <h3>No matching activities</h3>
        <p>Try another search or clear the filters.</p>

        <button class="btn btn-soft"
                data-action="clear">
          Clear filters
        </button>
      `
      : `
        <div class="empty-icon">👟</div>
        <h3>Your journey starts here.</h3>

        <p>Log your first activity to get started.</p>

        <button class="btn btn-primary"
                data-action="add">
          Log first activity
        </button>
      `;

    return;
  }

  filtered.forEach(entry => {
    const info = activities[entry.activity];

    const row = document.createElement("tr");

    const dots = Array.from({ length: 5 }, (_, index) => `
      <span class="energy-dot ${
        index < entry.energy ? "active" : ""
      }"></span>
    `).join("");

    row.innerHTML = `
      <td data-label="Activity">

        <div class="activity-name">

          <span class="activity-icon"
                style="background:${info.color}20">
            ${info.icon}
          </span>

          <span>
            ${entry.activity}
            ${entry.demo ? " (Demo)" : ""}
          </span>

        </div>
      </td>

      <td data-label="Date">
        ${formattedDate(entry.date)}
      </td>

      <td data-label="Duration">
        <strong>${entry.minutes} min</strong>
      </td>

      <td data-label="Energy">

        <div class="energy-display">
          ${dots}
          <span>${entry.energy}/5</span>
        </div>

      </td>

      <td data-label="Actions">

        <div class="actions">

          <button class="btn btn-soft btn-small edit">
            Edit
          </button>

          <button class="btn btn-danger btn-small delete">
            Delete
          </button>

        </div>
      </td>
    `;

    row.querySelector(".edit")
      .addEventListener("click", () => openActivity(entry));

    row.querySelector(".delete")
      .addEventListener("click", () => {
        deletingId = entry.id;

        $("deleteMessage").textContent =
          `Delete ${entry.minutes} minutes of
          ${entry.activity} from ${formattedDate(entry.date)}?`;

        $("deleteDialog").showModal();
      });

    $("historyRows").appendChild(row);
  });
}

/* ==========================================
   STOPWATCH
========================================== */

const presets = [
  ["🚶", "Quick Walk", "Walking", 10],
  ["🧘", "Mindful Stretch", "Yoga", 5],
  ["🚴", "Cycling Session", "Cycling", 20],
  ["🏃", "Running Session", "Running", 15],
  ["🏋️", "Workout Session", "Workout", 30]
];

let timer = {
  started: null,
  elapsed: 0,
  target: 0,
  activity: "",
  reached: false
};

function loadTimer() {
  try {
    const raw = sessionStorage.getItem(TIMER_KEY);

    if (!raw) return;

    const saved = JSON.parse(raw);

    if (
      Number.isFinite(saved.elapsed) &&
      saved.elapsed >= 0 &&
      (saved.started === null ||
        Number.isFinite(saved.started)) &&
      Number.isFinite(saved.target) &&
      saved.target >= 0 &&
      (saved.activity === "" ||
        Object.hasOwn(activities, saved.activity))
    ) {
      timer = saved;
    }
  } catch {
    // Timer remains usable within the current page.
  }
}

function saveTimer() {
  try {
    sessionStorage.setItem(
      TIMER_KEY,
      JSON.stringify(timer)
    );
  } catch {
    // Timer still works while the page is open.
  }
}

function elapsedTime() {
  return Math.max(
    0,
    timer.elapsed +
    (timer.started !== null
      ? Date.now() - timer.started
      : 0)
  );
}

function timerPage() {
  return `
    ${pageHeading(
      "Workout timer ⏱",
      "Stay focused. Enjoy the movement. Track every minute."
    )}

    <section class="equal-grid">

      <article class="card timer-card">

        <h2 class="card-title">Movement session</h2>

        <p class="subtitle" id="timerDescription">
          Choose a preset or start a free workout.
        </p>

        <div class="timer-orbit" id="timerOrbit">

          <div class="timer-inner">

            <div class="timer-value" id="timerValue">
              00:00:00
            </div>

            <div class="timer-status" id="timerStatus">
              READY
            </div>

          </div>
        </div>

        <div class="timer-controls">

          <button class="btn btn-primary"
                  id="toggleTimer"
                  data-action="timer-toggle">
            ▶ Start
          </button>

          <button class="btn btn-glass"
                  data-action="timer-reset">
            Reset
          </button>

          <button class="btn btn-glass"
                  data-action="timer-log">
            + Log Time
          </button>
        </div>

      </article>

      <article class="card">

        <div class="card-header">
          <div>
            <h2 class="card-title">Quick workouts</h2>

            <p class="subtitle">
              Choose a session that fits your schedule.
            </p>
          </div>
        </div>

        ${presets.map(([symbol, name, activity, minutes], index) => `
          <button class="preset ${
            timer.activity === activity &&
            timer.target === minutes
              ? "selected"
              : ""
          }" data-preset="${index}">

            <span class="preset-icon">${symbol}</span>

            <span>
              <strong>${name}</strong>
              <small>${activity}</small>
            </span>

            <b>${minutes} min</b>
          </button>
        `).join("")}

      </article>
    </section>

    <article class="card section-gap">

      <h2 class="card-title">How to use the timer</h2>

      <p class="subtitle">
        Start a stopwatch or choose a workout target.
        The timer continues when you visit another FitStreak
        page in the same browser tab. After completing at least
        one minute, select Log Time to save your completed whole
        minutes and energy rating.
      </p>
    </article>
  `;
}

function drawTimer() {
  if (!$("timerValue")) return;

  const elapsed = elapsedTime();
  const seconds = Math.floor(elapsed / 1000);

  const units = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60
  ];

  $("timerValue").textContent = units.map(
    number => String(number).padStart(2, "0")
  ).join(":");

  const running = timer.started !== null;

  $("timerOrbit").classList.toggle("running", running);

  const percentage = timer.target
    ? Math.min(100, elapsed / (timer.target * 60000) * 100)
    : (seconds % 60) / 60 * 100;

  $("timerOrbit").style.setProperty(
    "--timer-progress",
    `${percentage}%`
  );

  $("timerStatus").textContent =
    timer.reached
      ? "TARGET REACHED"
      : running
        ? "IN PROGRESS"
        : elapsed > 0
          ? "PAUSED"
          : "READY";

  $("toggleTimer").textContent = running
    ? "Ⅱ Pause"
    : elapsed > 0
      ? "▶ Resume"
      : "▶ Start";

  $("timerDescription").textContent = timer.target
    ? `${timer.activity} • ${timer.target} minute target`
    : "Free workout • Stopwatch mode";

  if (
    timer.target &&
    elapsed >= timer.target * 60000 &&
    !timer.reached
  ) {
    timer.reached = true;
    saveTimer();

    celebrate(45);

    notify(
      "Workout target reached!",
      "Great effort! Log your completed session.",
      "🎉"
    );
  }
}

function pauseTimer() {
  if (timer.started === null) return;

  timer.elapsed = elapsedTime();
  timer.started = null;

  saveTimer();
  drawTimer();
}

function toggleTimer() {
  if (timer.started !== null) {
    pauseTimer();
  } else {
    timer.started = Date.now();
    saveTimer();
    drawTimer();
  }
}

function resetTimer() {
  timer = {
    started: null,
    elapsed: 0,
    target: 0,
    activity: "",
    reached: false
  };

  saveTimer();
  drawTimer();

  document.querySelectorAll(".preset").forEach(button =>
    button.classList.remove("selected")
  );
}

function selectPreset(index) {
  if (elapsedTime() > 0) {
    const agreed = confirm(
      "Replace the current timer session?"
    );

    if (!agreed) return;
  }

  const [, , activity, minutes] = presets[index];

  resetTimer();

  timer.target = minutes;
  timer.activity = activity;

  saveTimer();
  renderPage();

  notify(
    "Workout selected",
    `${minutes} minutes of ${activity}. Press Start when ready.`,
    activities[activity].icon
  );
}

function logTimer() {
  const minutes = Math.floor(elapsedTime() / 60000);

  if (minutes < 1) {
    notify(
      "Keep going!",
      "Complete at least one minute to log your session.",
      "⏱"
    );

    return;
  }

  if (minutes > 1440) {
    notify(
      "Session too long",
      "Record your activity in separate daily entries.",
      "⚠️"
    );

    return;
  }

  pauseTimer();

  openActivity(null, {
    minutes,
    activity: timer.activity
  });
}

/* ==========================================
   MODALS
========================================== */

function modals() {
  return `
    <dialog id="activityDialog"
            aria-labelledby="activityTitle">

      <div class="modal-header">

        <h2 id="activityTitle">Log activity</h2>

        <button class="close-btn"
                data-close="activityDialog"
                aria-label="Close">
          ×
        </button>

      </div>

      <form id="activityForm">

        <div class="field">

          <label for="entryDate">Activity date</label>

          <input type="date"
                 id="entryDate"
                 min="0001-01-01"
                 max="${dateKey()}"
                 required>

        </div>

        <div class="field">

          <label for="entryActivity">Activity type</label>

          <select id="entryActivity" required>
            <option value="">Choose an activity</option>

            ${activityOptions()}
          </select>

        </div>

        <div class="field">

          <label for="entryMinutes">Active minutes</label>

          <input type="number"
                 id="entryMinutes"
                 min="1"
                 max="1440"
                 step="1"
                 placeholder="e.g. 30"
                 required>

        </div>

        <div class="field">

          <span class="field-label">
            How did you feel afterwards?
          </span>

          <div class="energy-options">

            ${energyFaces.map((emoji, index) => `
              <label>

                <input type="radio"
                       name="energy"
                       value="${index + 1}"
                       aria-label="${index + 1} out of 5"
                       required>

                <span class="energy-choice">

                  ${emoji}

                  <small>${index + 1}</small>

                </span>

              </label>
            `).join("")}

          </div>
        </div>

        <div class="error" id="entryError" role="alert"></div>

        <button type="submit"
                class="btn btn-primary full"
                id="saveActivityButton">
          Save Activity
        </button>

      </form>

    </dialog>

    <dialog id="goalDialog"
            aria-labelledby="goalTitle">

      <div class="modal-header">

        <h2 id="goalTitle">Set your goal 🎯</h2>

        <button class="close-btn"
                data-close="goalDialog"
                aria-label="Close">
          ×
        </button>

      </div>

      <p class="help">
        Choose a target for today and the previous six days.
        Your progress will update automatically.
      </p>

      <form id="goalForm">

        <div class="field">

          <label for="goalInput">
            Weekly active minutes
          </label>

          <input type="number"
                 min="1"
                 max="10080"
                 step="1"
                 id="goalInput"
                 required>

        </div>

        <p class="error" id="goalError" role="alert"></p>

        <button class="btn btn-primary full"
                type="submit">
          Update Goal
        </button>

      </form>

    </dialog>

    <dialog id="deleteDialog"
            aria-labelledby="deleteTitle">

      <div class="modal-header">

        <h2 id="deleteTitle">Delete activity?</h2>

        <button class="close-btn"
                data-close="deleteDialog"
                aria-label="Close">
          ×
        </button>

      </div>

      <p class="help" id="deleteMessage"></p>

      <div class="actions">

        <button class="btn btn-soft"
                data-close="deleteDialog">
          Cancel
        </button>

        <button class="btn btn-danger"
                data-action="confirm-delete">
          Delete activity
        </button>

      </div>

    </dialog>
  `;
}

/* ==========================================
   ACTIVITY MANAGEMENT
========================================== */

function openActivity(entry = null, recorded = null) {
  $("activityForm").reset();

  editingId = entry?.id || null;
  timerLogging = Boolean(recorded);

  $("entryError").textContent = "";

  $("activityTitle").textContent = entry
    ? "Edit activity"
    : "Log activity ⚡";

  $("saveActivityButton").textContent = entry
    ? "Save Changes"
    : "Save Activity";

  $("entryDate").max = dateKey();

  $("entryDate").value =
    entry?.date || dateKey();

  $("entryActivity").value =
    entry?.activity || recorded?.activity || "";

  $("entryMinutes").value =
    entry?.minutes || recorded?.minutes || "";

  if (entry) {
    document.querySelector(
      `input[name="energy"][value="${entry.energy}"]`
    ).checked = true;
  }

  $("activityDialog").showModal();
}

function saveActivity(event) {
  event.preventDefault();

  const date = $("entryDate").value;
  const activity = $("entryActivity").value;
  const minutes = Number($("entryMinutes").value);

  const selectedEnergy = document.querySelector(
    'input[name="energy"]:checked'
  );

  const energy = Number(selectedEnergy?.value);

  if (!validDate(date)) {
    $("entryError").textContent =
      "Choose a real date that is not in the future.";

    return;
  }

  if (!Object.hasOwn(activities, activity)) {
    $("entryError").textContent =
      "Please select an activity.";

    return;
  }

  if (
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 1440
  ) {
    $("entryError").textContent =
      "Enter a whole number from 1 to 1,440 minutes.";

    return;
  }

  if (
    !Number.isInteger(energy) ||
    energy < 1 ||
    energy > 5
  ) {
    $("entryError").textContent =
      "Choose an energy rating from 1 to 5.";

    return;
  }

  const sameDay = entries.filter(entry =>
    entry.date === date &&
    entry.id !== editingId
  );

  if (sumMinutes(sameDay) + minutes > 1440) {
    $("entryError").textContent =
      "A day cannot contain more than 1,440 active minutes.";

    return;
  }

  const original = entries.find(
    entry => entry.id === editingId
  );

  if (editingId && !original) {
    $("entryError").textContent =
      "This activity no longer exists.";

    return;
  }

  const nextEntry = {
    id: editingId || uniqueId(),
    date,
    activity,
    minutes,
    energy,
    created: original?.created || Date.now(),
    demo: original?.demo || false
  };

  const nextEntries = editingId
    ? entries.map(entry =>
        entry.id === editingId ? nextEntry : entry
      )
    : [...entries, nextEntry];

  const previousBadges = achievementData();

  if (!saveData(nextEntries)) {
    $("entryError").textContent =
      "Unable to save. Check browser storage.";

    return;
  }

  $("activityDialog").close();

  if (timerLogging) {
    resetTimer();
    timerLogging = false;
  }

  const earned = checkRewards(previousBadges);

  if (earned && page === "achievements") {
    badgeTab = "earned";
  }

  renderPage();

  if (!earned) {
    const goodActivity =
      !editingId &&
      (minutes >= 30 || energy === 5);

    if (goodActivity) {
      celebrate(25);

      notify(
        "Great effort!",
        `${minutes} minutes of ${activity} saved. Keep it up!`,
        "🌟"
      );

    } else {
      notify(
        editingId ? "Activity updated" : "Activity saved!",
        `${minutes} minutes of ${activity} recorded.`,
        activities[activity].icon
      );
    }
  }
}

function openGoal() {
  $("goalInput").value = goal;
  $("goalError").textContent = "";

  $("goalDialog").showModal();
}

function saveGoal(event) {
  event.preventDefault();

  const nextGoal = Number($("goalInput").value);

  if (
    !Number.isInteger(nextGoal) ||
    nextGoal < 1 ||
    nextGoal > 10080
  ) {
    $("goalError").textContent =
      "Enter a whole number between 1 and 10,080.";

    return;
  }

  const previousBadges = achievementData();

  if (!saveData(entries, nextGoal)) {
    $("goalError").textContent =
      "Your goal could not be saved.";

    return;
  }

  $("goalDialog").close();

  const earned = checkRewards(previousBadges);

  renderPage();

  if (!earned) {
    notify(
      "Goal updated!",
      `Your new target is ${goal} active minutes.`,
      "🎯"
    );
  }
}

function deleteActivity() {
  const updated = entries.filter(
    entry => entry.id !== deletingId
  );

  if (saveData(updated)) {
    $("deleteDialog").close();

    newBadges = [];

    renderPage();

    notify(
      "Activity removed",
      "Your statistics have been updated.",
      "🗑️"
    );
  }
}

/* ==========================================
   DEMONSTRATION DATA
========================================== */

function toggleDemoData() {
  if (entries.some(entry => entry.demo)) {
    const agreed = confirm(
      "Remove all fictional demo activities? Your own activities will remain."
    );

    if (!agreed) return;

    const updated = entries.filter(entry => !entry.demo);

    if (saveData(updated)) {
      newBadges = [];

      renderPage();

      notify(
        "Demo removed",
        "Your personal activities have been preserved.",
        "✅"
      );
    }

    return;
  }

  const sample = [
    [-6, "Walking", 25, 4],
    [-5, "Cycling", 30, 5],
    [-4, "Sports", 35, 4],
    [-2, "Running", 25, 4],
    [-1, "Walking", 20, 3],
    [-1, "Yoga", 15, 5],
    [0, "Cycling", 30, 5]
  ];

  const updated = [...entries];

  const previousBadges = achievementData();

  sample.forEach(([offset, activity, minutes, energy], index) => {
    const date = dayOffset(offset);

    const total = sumMinutes(
      updated.filter(entry => entry.date === date)
    );

    if (total + minutes <= 1440) {
      updated.push({
        id: uniqueId(),
        date,
        activity,
        minutes,
        energy,
        created: Date.now() + index,
        demo: true
      });
    }
  });

  if (saveData(updated)) {
    checkRewards(previousBadges);

    renderPage();

    notify(
      "Demo data loaded",
      "Fictional activities are included in your dashboard.",
      "✨"
    );
  }
}

/* ==========================================
   PAGE RENDERER
========================================== */

const pageRenderers = {
  dashboard: dashboardPage,
  analytics: analyticsPage,
  achievements: achievementsPage,
  history: historyPage,
  timer: timerPage
};

function renderPage() {
  const titles = {
    dashboard: "Dashboard",
    analytics: "Analytics",
    achievements: "Achievements",
    history: "Activity History",
    timer: "Workout Timer"
  };

  document.title = `FitStreak — ${titles[page]}`;

  $("pageContent").innerHTML =
    pageRenderers[page]();

  animateCounters();

  if (page === "history") {
    setupHistory();
  }

  if (page === "timer") {
    drawTimer();
  }
}

/* ==========================================
   BUTTON EVENTS
========================================== */

document.addEventListener("click", event => {
  const button = event.target.closest("button");

  if (!button) return;

  if (button.dataset.close) {
    $(button.dataset.close).close();
    return;
  }

  if (button.dataset.tab) {
    badgeTab = button.dataset.tab;

    document.querySelectorAll("[data-tab]")
      .forEach(tab => {
        const active = tab.dataset.tab === badgeTab;

        tab.classList.toggle("active", active);

        tab.setAttribute(
          "aria-pressed",
          String(active)
        );
      });

    $("badgeGrid").innerHTML = filteredBadgeCards();

    return;
  }

  if (button.hasAttribute("data-preset")) {
    selectPreset(Number(button.dataset.preset));
    return;
  }

  const action = button.dataset.action;

  switch (action) {
    case "add":
      openActivity();
      break;

    case "goal":
      openGoal();
      break;

    case "demo":
      toggleDemoData();
      break;

    case "confirm-delete":
      deleteActivity();
      break;

    case "clear":
      Object.keys(filters).forEach(key => {
        filters[key] = "";
      });

      renderPage();
      break;

    case "timer-toggle":
      toggleTimer();
      break;

    case "timer-reset":
      if (
        elapsedTime() === 0 ||
        confirm("Reset your current workout timer?")
      ) {
        resetTimer();
      }
      break;

    case "timer-log":
      logTimer();
      break;
  }
});

/* ==========================================
   INITIALIZATION
========================================== */

function initialise() {
  $("app").innerHTML = `
    ${navigation()}

    <main class="container">

      <div id="pageContent"></div>

      <footer class="footer">
        <strong>FitStreak ⚡</strong>
        — Every move counts.
        <br>
        Your activities stay in this browser.
        No account required.
      </footer>

    </main>

    ${modals()}
  `;

  loadData();
  loadTimer();

  if (page === "achievements") {
    readNewBadges();
  }

  renderPage();

  $("activityForm").addEventListener(
    "submit",
    saveActivity
  );

  $("goalForm").addEventListener(
    "submit",
    saveGoal
  );

  $("activityDialog").addEventListener("cancel", () => {
    timerLogging = false;
  });

  if (page === "timer") {
    setInterval(drawTimer, 250);
  }

  let previousDate = dateKey();

  setInterval(() => {
    if (previousDate !== dateKey()) {
      previousDate = dateKey();

      $("entryDate").max = dateKey();

      renderPage();
    }
  }, 30000);

  window.addEventListener("storage", event => {
    if (event.key === STORAGE_KEY || event.key === null) {
      loadData();
      renderPage();
    }
  });

  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      loadData();
      loadTimer();
      renderPage();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      if (previousDate !== dateKey()) {
        previousDate = dateKey();
        renderPage();
      }

      drawTimer();
    }
  });
}

initialise();