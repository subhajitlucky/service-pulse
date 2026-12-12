const icon = (path) =>
  `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const layers = icon("M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5");
const calendar = icon(
  "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M3 10h18 M8 3v4 M16 3v4",
);
const down = icon("M6 9l6 6 6-6");
const check = icon("m5 12 4 4L19 6");

function popup(container, id, title, symbol, role) {
  const trigger = document.createElement("button");
  trigger.className = "pf-trigger";
  trigger.type = "button";
  trigger.innerHTML = symbol + "<span></span>" + down;
  trigger.setAttribute("aria-haspopup", role);
  trigger.setAttribute("aria-controls", id);
  const panel = document.createElement("div");
  panel.id = id;
  panel.className = "pf-panel";
  panel.popover = "auto";
  panel.setAttribute("role", role);
  panel.setAttribute("aria-label", title);
  trigger.popoverTargetElement = panel;
  container.append(trigger, panel);
  function position() {
    const anchor = trigger.getBoundingClientRect();
    const below = innerHeight - anchor.bottom - 16;
    const above = anchor.top - 16;
    panel.style.maxHeight = Math.max(above, below) + "px";
    const height = panel.offsetHeight;
    panel.style.top =
      (height > below && above > below
        ? anchor.top - height - 8
        : anchor.bottom + 8) + "px";
    panel.style.left =
      Math.max(
        8,
        Math.min(
          innerWidth - panel.offsetWidth - 8,
          anchor.right - panel.offsetWidth,
        ),
      ) + "px";
  }
  panel.addEventListener("toggle", () => {
    const open = panel.matches(":popover-open");
    if (open) {
      position();
      panel.querySelector('[tabindex="0"]').focus({ preventScroll: true });
      window.addEventListener("resize", position);
      window.addEventListener("scroll", position);
    } else {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position);
    }
  });
  return { panel, label: trigger.querySelector("span") };
}

function navigate(panel, items) {
  panel.addEventListener("keydown", (e) => {
    const index = items.indexOf(e.target);
    if (index < 0) return;
    const grid = panel.role === "dialog";
    const next = {
      ArrowDown: index + (grid ? 7 : 1),
      ArrowUp: index - (grid ? 7 : 1),
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    items[index].tabIndex = -1;
    const target = items[Math.max(0, Math.min(next, items.length - 1))];
    target.tabIndex = 0;
    target.focus();
  });
}

export function initFilters(container, names, days, onChange) {
  container.classList.add("pulse-filters");
  const services = popup(container, "pf-services", "Service", layers, "menu");
  const dates = popup(container, "pf-dates", "Date range", calendar, "dialog");
  const last = days.length - 1;
  let service = "",
    start = 0,
    end = last;
  const day = (i) => Number(days[i].slice(-2));
  const range = (a, b) =>
    "Oct " + day(a) + (a === b ? "" : " – " + day(b)) + ", 2026";
  const options = ["", ...names].map((name) => {
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitemradio");
    item.textContent = name || "All services";
    item.insertAdjacentHTML("beforeend", check);
    item.onclick = () => {
      services.panel.hidePopover();
      setService(name);
    };
    services.panel.append(item);
    return item;
  });
  navigate(services.panel, options);
  function sync() {
    services.label.textContent = service || "All services";
    dates.label.textContent = range(start, end);
    options.forEach((item, i) => {
      const selected = service === (i ? names[i - 1] : "");
      item.setAttribute("aria-checked", String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
  }
  function setService(name) {
    service = name;
    sync();
    onChange({ service, start: days[start], end: days[end] });
  }
  services.panel.addEventListener("beforetoggle", sync);

  const panel = dates.panel;
  panel.innerHTML = `
  <strong>October 2026</strong>
  <div class="pf-presets"></div>
  <div class="pf-grid">
   ${["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((w) => '<span aria-hidden="true">' + w + "</span>").join("")}
  </div>
  <div class="pf-actions"><output></output><button type="button">Apply</button></div>`;
  const grid = panel.querySelector(".pf-grid");
  let a, b, pickingEnd;
  const presets = [7, 14, 30].map((n) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Last " + n + " days";
    button.onclick = () => {
      a = days.length - n;
      b = last;
      pickingEnd = false;
      paint();
    };
    panel.querySelector(".pf-presets").append(button);
    return button;
  });
  const cells = days.map((iso, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = day(i);
    button.setAttribute("aria-label", "October " + day(i) + ", 2026");
    if (!i) button.style.gridColumnStart = new Date(iso).getUTCDay() + 1;
    button.onclick = () => {
      if (pickingEnd) {
        [a, b] = [Math.min(a, i), Math.max(a, i)];
      } else a = b = i;
      pickingEnd = !pickingEnd;
      paint(i);
    };
    grid.append(button);
    return button;
  });
  navigate(panel, cells);
  function paint(focus = a) {
    cells.forEach((button, i) => {
      button.tabIndex = i === focus ? 0 : -1;
      button.classList.toggle("pf-edge", i === a || i === b);
      button.setAttribute("aria-pressed", String(i >= a && i <= b));
    });
    presets.forEach((el, i) =>
      el.setAttribute(
        "aria-pressed",
        String(b === last && b - a + 1 === [7, 14, 30][i]),
      ),
    );
    panel.querySelector("output").textContent = pickingEnd
      ? "Oct " + day(a) + " · Pick end or apply"
      : range(a, b);
  }
  panel.addEventListener("beforetoggle", () => {
    a = start;
    b = end;
    pickingEnd = false;
    paint();
  });
  panel.querySelector(".pf-actions button").onclick = () => {
    start = a;
    end = b;
    panel.hidePopover();
    setService(service);
  };
  sync();
  return {
    setService,
    reset() {
      start = 0;
      end = last;
      setService("");
    },
  };
}
