"use strict";

(() => {
  const byId = (id) => document.getElementById(id);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const element = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const press = (buttons, active) =>
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === active)));

  // Both the displayed code and the runner use the functions tested in test/.
  const isRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const validId = (v) => typeof v === "string" && v.trim().length > 0;
  const examples = {
    stream: {
      fn: readStream,
      title: "Stream validation",
      hint: "A model can send text before the connection drops. Remove the final completion flag and run the function again.",
      inputs: {
        Complete: [{ text: "Hello, " }, { text: "Bruce." }, { done: true }],
        Interrupted: [{ text: "Part of an answer" }],
        "Final token": [
          { text: "Almost " },
          { text: "done!", done: true }
        ],
        "Server error": [{ text: "Here is " }, { error: "Service unavailable" }],
      },
      run(chunks) {
        if (
          chunks.some(
            (p) =>
              !isRecord(p) ||
              ("text" in p && typeof p.text !== "string") ||
              ("done" in p && typeof p.done !== "boolean") ||
              ("error" in p && !validId(p.error)),
          )
        ) {
          throw Error("Use objects with text, a boolean done flag or a nonempty error message.");
        }
        return [...readStream(chunks)].join("") || "(Empty response)";
      },
    },
    events: {
      fn: latest,
      title: "Event replay",
      hint: "Keep the newest snapshot for each order. Older revisions are ignored. If two revisions tie, the first one wins.",
      inputs: {
        "Out of order": [
          { id: "A", rev: 2, state: "Paid" },
          { id: "A", rev: 1, state: "Open" },
        ],
        Duplicate: [
          { id: "B", rev: 1, state: "Paid" },
          { id: "B", rev: 1, state: "Paid" },
        ],
        "Two orders": [
          { id: "A", rev: 1, state: "Open" },
          { id: "B", rev: 3, state: "Paid" },
          { id: "A", rev: 2, state: "Shipped" },
        ],
        "Tied revisions": [
          { id: "A", rev: 2, state: "Paid" },
          { id: "A", rev: 2, state: "Cancelled" },
        ],
      },
      run(events) {
        if (
          !events.every((e) => isRecord(e) && validId(e.id) && Number.isSafeInteger(e.rev) && e.rev >= 0)
        ) {
          throw Error("Each event needs a string id and a nonnegative integer rev.");
        }
        return latest(events);
      },
    },
    search: {
      fn: fuse,
      title: "Rank fusion",
      hint: "Combine two ranked lists of document IDs. Each list gives a document one vote, weighted by its position. A document that appears in both can take first place.",
      inputs: {
        "Two lists": [
          ["Billing", "Refunds", "Orders"],
          ["Returns", "Refunds", "Shipping"],
        ],
        Duplicate: [
          ["Red", "Red", "Blue"],
          ["Blue", "Green"],
        ],
        "No matches": [[], []],
      },
      run(lists) {
        if (!lists.every((list) => Array.isArray(list) && list.every(validId))) {
          throw Error("Use an array of ranked lists containing nonempty document names.");
        }
        return fuse(lists).map(([document, score]) => ({ document, score: Number(score.toFixed(6)) }));
      },
    },
  };

  // This tokenizer highlights only the built-in functions. User input stays plain text.
  const tokens =
    /("[^"]*"|\b(?:function|for|of|const|new|if|continue|throw|return|yield|true)\b|\b\d+\b|\b\w+(?=\())/g;
  function highlight(fn) {
    const code = element("code", "");
    fn.toString()
      .split("\n")
      .forEach((text, i) => {
        const row = element("span", "");
        row.className = "line";
        row.dataset.line = i + 1;
        const content = element("span", "");
        text.split(tokens).forEach((part, index) => {
          if (index % 2 === 0) return content.append(part);
          const token = element("span", part);
          token.className =
            part[0] === '"'
              ? "string"
              : /^\d+$/.test(part)
                ? "number"
                : /^(?:readStream|latest|fuse|Map|Error|Set|sort|forEach|get|set)$/.test(part)
                  ? "method"
                  : "keyword";
          content.append(token);
        });
        row.append(content);
        code.append(row);
      });
    byId("code").replaceChildren(code);
    byId("code").scrollLeft = 0;
  }
  let selected;
  let copyTimer;
  const files = all("[data-file]");
  function selectFile(button) {
    selected = examples[button.dataset.file];
    highlight(selected.fn);
    press(files, button);
    byId("current").textContent = selected.title;
    byId("copy").classList.remove("done");
  }
  for (const button of files) button.onclick = () => selectFile(button);
  selectFile(files[0]);
  byId("copy").onclick = async function () {
    const source = selected.fn.toString();
    try {
      await navigator.clipboard.writeText(source);
    } catch {
      const area = element("textarea", source);
      area.className = "vh";
      document.body.append(area);
      area.select();
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } catch {}
      area.remove();
      this.focus();
      if (!copied) {
        window.prompt("Copy this function", source);
        return;
      }
    }
    this.classList.add("done");
    byId("copied").textContent = "Function copied.";
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      this.classList.remove("done");
      byId("copied").textContent = "";
    }, 1700);
  };

  const runner = byId("runner");
  const payload = byId("payload");
  const output = byId("out");
  let active;
  function execute() {
    output.classList.remove("error");
    try {
      const input = JSON.parse(payload.value);
      if (!Array.isArray(input)) throw Error("Enter a JSON array.");
      const value = active.run(input);
      output.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);
    } catch (err) {
      output.classList.add("error");
      output.textContent = (err instanceof SyntaxError ? "Invalid JSON. " : "") + err.message;
    }
    output.scrollTop = 0;
  }
  function openRunner(key) {
    active = examples[key];
    byId("rtitle").textContent = active.title;
    byId("rdesc").textContent = active.hint;
    byId("sourcefile").href = "src/" + key + ".js";
    const options = byId("presets");
    options.replaceChildren();
    for (const [name, value] of Object.entries(active.inputs)) {
      const button = element("button", name);
      button.onclick = () => {
        press(all("button", options), button);
        payload.value = "[\n" + value.map((item) => "  " + JSON.stringify(item)).join(",\n") + "\n]";
        execute();
      };
      options.append(button);
    }
    options.firstElementChild.click();
    runner.showModal();
    runner.scrollTop = 0;
  }
  byId("try").onclick = () =>
    openRunner(files.find((f) => f.getAttribute("aria-pressed") === "true").dataset.file);
  for (const button of all("[data-run]")) button.onclick = () => openRunner(button.dataset.run);
  byId("execute").onclick = execute;
  payload.oninput = () => {
    press(all("#presets button"), null);
    output.classList.remove("error");
    output.textContent = "Run again to see the updated result.";
  };
  payload.onkeydown = (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") execute();
  };
  byId("closerun").onclick = () => runner.close();

  // Original files stay unmodified. The viewer sizes the image to the available space.
  const viewer = byId("viewer");
  const viewport = byId("viewport");
  const image = byId("original");
  let zoom = 1;
  function setZoom(amount) {
    zoom = Math.min(6, Math.max(1, amount));
    const scale = Math.min(
      viewport.clientWidth / image.naturalWidth,
      viewport.clientHeight / image.naturalHeight,
      1,
    );
    const x = (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth;
    const y = (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight;
    image.style.width = Math.round(image.naturalWidth * scale * zoom) + "px";
    viewport.scrollLeft = x * viewport.scrollWidth - viewport.clientWidth / 2;
    viewport.scrollTop = y * viewport.scrollHeight - viewport.clientHeight / 2;
    byId("less").disabled = zoom <= 1;
    byId("more").disabled = zoom >= 6;
    image.style.cursor = zoom === 1 ? "zoom-in" : "zoom-out";
  }
  function fitImage() {
    if (viewer.open && image.naturalWidth) setZoom(1);
  }
  byId("fit").onclick = fitImage;
  byId("less").onclick = () => setZoom(zoom / 1.5);
  byId("more").onclick = () => setZoom(zoom * 1.5);
  byId("closepic").onclick = () => viewer.close();
  image.onclick = () => setZoom(zoom === 1 ? 2 : 1);
  image.onload = fitImage;
  window.addEventListener("resize", fitImage);
  for (const gallery of all(".gallery")) {
    const slides = all(".frame", gallery);
    const controls = all("[data-slide]", gallery);
    controls.forEach((button, n) => {
      button.onclick = () => {
        press(controls, button);
        slides.forEach((frame, i) => {
          frame.hidden = n !== i;
        });
      };
    });
    slides.forEach((slide, n) => {
      const link = slide.querySelector(".enlarge");
      link.onclick = (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        image.src = link.href;
        image.alt = link.querySelector("img").alt;
        byId("full").href = link.href;
        byId("visualtitle").textContent = (
          controls[n] || gallery.querySelector("figcaption")
        ).textContent;
        byId("credit").replaceChildren(
          ...[...slide.querySelector(".attribution").childNodes].map((node) => node.cloneNode(true)),
        );
        viewer.showModal();
        fitImage();
      };
    });
  }
  for (const d of [viewer, runner])
    d.onclick = (event) => {
      if (event.target !== d) return;
      const r = d.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        d.close();
    };
  const root = document.documentElement;
  byId("theme").onclick = () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("bl-color", root.dataset.theme);
    } catch {}
  };
  const navigation = byId("navigation");
  const mobile = byId("mobile");
  function menu(open) {
    navigation.classList.toggle("open", open);
    mobile.setAttribute("aria-expanded", String(open));
  }
  mobile.onclick = () => menu(!navigation.classList.contains("open"));
  document.addEventListener("click", (e) => {
    if (!mobile.contains(e.target)) menu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && navigation.classList.contains("open")) {
      menu(false);
      mobile.focus();
    }
  });
  const links = all("a", navigation);
  const sections = links.map((a) => document.querySelector(a.hash));
  function updateNav() {
    const active =
      window.innerHeight + scrollY >= document.documentElement.scrollHeight - 4
        ? sections.length - 1
        : Math.max(
            0,
            sections.findLastIndex((el) => el.getBoundingClientRect().top <= 130),
          );
    links.forEach((link, index) => {
      if (index === active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll", updateNav, { passive: true });
  updateNav();
})();
