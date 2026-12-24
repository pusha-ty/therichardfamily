(function () {
  const toggle = document.getElementById("notes-toggle");
  const stored = localStorage.getItem("richard-notes");
  if (stored === "hidden") document.body.classList.add("hide-notes");
  function syncToggle() {
    if (!toggle) return;
    const hidden = document.body.classList.contains("hide-notes");
    toggle.textContent = hidden ? "Show editorial notes" : "Hide editorial notes";
    toggle.setAttribute("aria-pressed", hidden ? "false" : "true");
  }
  if (toggle) {
    toggle.addEventListener("click", function () {
      document.body.classList.toggle("hide-notes");
      localStorage.setItem(
        "richard-notes",
        document.body.classList.contains("hide-notes") ? "hidden" : "shown"
      );
      syncToggle();
    });
    syncToggle();
  }

  const contents = document.getElementById("contents-toggle");
  const sidebar = document.getElementById("sidebar");
  if (contents && sidebar) {
    contents.addEventListener("click", function () {
      const open = sidebar.classList.toggle("open");
      contents.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  if (location.hash) {
    const target = document.querySelector(location.hash);
    if (target) target.scrollIntoView({ block: "start" });
    const hashLink = document.querySelector('.sidebar a[href$="' + location.hash + '"], .top-toc a[href$="' + location.hash + '"]');
    if (hashLink) hashLink.setAttribute("aria-current", "location");
  }

  const dialog = document.getElementById("lightbox");
  if (dialog) {
    const img = dialog.querySelector("img");
    const cap = dialog.querySelector("p");
    document.querySelectorAll("[data-full]").forEach(function (button) {
      button.addEventListener("click", function () {
        img.src = button.getAttribute("data-full");
        img.alt = button.getAttribute("data-caption") || "Photograph from the book";
        cap.textContent = button.getAttribute("data-caption") || "";
        dialog.showModal();
      });
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });
  }
})();
