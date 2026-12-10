// Progressive enhancement only: every page works and shows all content without this file.
(function () {
    var root = document.documentElement;
    var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

    // The browser tab shows a batch of seven dog-eared pages, each turned by a random quarter turn. Like LevelHead,
    // they roll back upright one after another from left to right, rest, then scramble again. Full-height block
    // glyphs of one width keep the tab filled and centred. The static <title> stays in the HTML for search engines.
    if (!reduceMotion) {
        var pages = "▙▛▜▟", turned = [], tick = 0;
        var scramble = function () {
            turned = [];
            for (var i = 0; i < 7; i++) turned.push(1 + Math.floor(Math.random() * 3));
            tick = 0;
        };
        var draw = function () {
            document.title = turned.map(function (t) { return pages.charAt(t); }).join(" ");
        };
        var step = function () {
            var done = true;
            turned = turned.map(function (t, i) {
                if (t === 0) return 0;
                done = false;
                return i <= tick ? t - 1 : t;
            });
            tick += 1;
            draw();
            if (done) { setTimeout(function () { scramble(); draw(); setTimeout(step, 700); }, 2400); return; }
            setTimeout(step, 140);
        };
        scramble();
        draw();
        setTimeout(step, 700);
    }

    // Theme toggle, remembered per visitor.
    var toggle = document.querySelector(".theme-toggle");
    if (toggle) {
        var label = function () {
            var dark = root.getAttribute("data-theme") === "dark";
            toggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
            toggle.setAttribute("aria-pressed", String(dark));
        };
        label();
        var apply = function (next) {
            root.setAttribute("data-theme", next);
            try { localStorage.setItem("theme", next); } catch (e) { /* private mode: keep it for this page only */ }
            label();
        };
        toggle.addEventListener("click", function () {
            var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
            if (reduceMotion) { apply(next); return; }
            if (!document.startViewTransition || document.hidden) {
                // Older browsers: cross-fade every colour together instead of letting them snap one by one.
                root.classList.add("theme-fade");
                apply(next);
                setTimeout(function () { root.classList.remove("theme-fade"); }, 450);
                return;
            }
            // The new theme grows out of the toggle as a circle.
            var box = toggle.getBoundingClientRect();
            var x = box.left + box.width / 2, y = box.top + box.height / 2;
            var radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
            document.startViewTransition(function () { apply(next); }).ready.then(function () {
                root.animate(
                    { clipPath: ["circle(0px at " + x + "px " + y + "px)", "circle(" + radius + "px at " + x + "px " + y + "px)"] },
                    { duration: 560, easing: "cubic-bezier(.2, .7, .2, 1)", pseudoElement: "::view-transition-new(root)" }
                );
            }).catch(function () { /* the browser skipped the animation; the theme has still switched */ });
        });
    }

    // Gentle fade-up for blocks below the fold as they scroll into view. Anything already on screen is never
    // hidden, and nothing animates for reduced motion or in a background tab.
    var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
    if (!reduceMotion && !document.hidden && "IntersectionObserver" in window) {
        var fold = window.innerHeight;
        var later = reveals.filter(function (el) { return el.getBoundingClientRect().top > fold; });
        var seen = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) { entry.target.classList.add("in"); seen.unobserve(entry.target); }
            });
        }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
        later.forEach(function (el) {
            var index = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
            el.style.setProperty("--delay", Math.min(index, 5) * 0.06 + "s");
            el.classList.add("pre");
            seen.observe(el);
        });
        // If the tab is hidden later, show everything rather than leave blocks waiting.
        document.addEventListener("visibilitychange", function () {
            if (document.hidden) later.forEach(function (el) { el.classList.add("in"); });
        });
    }

    // Looping clips autoplay muted; under reduced motion they stay still with controls to play by choice.
    if (reduceMotion) {
        document.querySelectorAll("video[autoplay]").forEach(function (video) {
            video.pause();
            video.removeAttribute("autoplay");
            video.controls = true;
        });
    }

    // Hovering a card shows its clip (CSS fades it in); the clip plays only while hovered or focused.
    if (!reduceMotion) {
        document.querySelectorAll("video.swap").forEach(function (clip) {
            var card = clip.closest(".pub, .highlight, .project");
            var play = function () { clip.play().catch(function () { /* still loading or blocked: the still stays */ }); };
            var rest = function () { clip.pause(); clip.currentTime = 0; };
            card.addEventListener("mouseenter", play);
            card.addEventListener("focusin", play);
            card.addEventListener("mouseleave", rest);
            card.addEventListener("focusout", rest);
        });
    }

    // Top bar shadow, back-to-top button and reading progress share one scroll handler.
    var bar = document.querySelector(".topbar");
    var toTop = document.querySelector(".to-top");
    var progress = document.querySelector(".progress");
    var article = document.querySelector(".article");
    var ticking = false;
    function onScroll() {
        ticking = false;
        var y = window.scrollY;
        if (bar) bar.classList.toggle("scrolled", y > 8);
        if (toTop) toTop.classList.toggle("show", y > 700);
        if (progress && article) {
            var start = article.offsetTop, span = article.offsetHeight - window.innerHeight;
            progress.style.transform = "scaleX(" + Math.max(0, Math.min(1, (y - start) / Math.max(span, 1))) + ")";
        }
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();
    if (toTop) toTop.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); });

    // Highlight the section currently in view in Quick Links (home) and On This Page (posts).
    document.querySelectorAll("[data-spy]").forEach(function (nav) {
        var links = Array.prototype.slice.call(nav.querySelectorAll("a[href^='#']"));
        var targets = links.map(function (a) { return document.getElementById(decodeURIComponent(a.hash.slice(1))); });
        if (!("IntersectionObserver" in window) || !targets.length) return;
        var visible = new Map();
        var spy = new IntersectionObserver(function (entries) {
            entries.forEach(function (e) { visible.set(e.target, e.isIntersecting); });
            var current = targets.findIndex(function (t) { return t && visible.get(t); });
            links.forEach(function (a, i) { a.classList.toggle("active", i === current); });
        }, { rootMargin: "-84px 0px -55% 0px" });
        targets.forEach(function (t) { if (t) spy.observe(t); });
    });

    // News: show the eight latest, with a button for the rest.
    var news = document.querySelector(".news-list");
    var newsButton = document.querySelector("[data-news-toggle]");
    if (news && newsButton && news.children.length > 8) {
        news.classList.add("collapsed");
        newsButton.hidden = false;
        newsButton.addEventListener("click", function () {
            var open = news.classList.toggle("collapsed") === false;
            newsButton.setAttribute("aria-expanded", String(open));
            newsButton.textContent = open ? "Show less" : "More news";
        });
    }

    // Writing filters: show posts carrying the chosen topic.
    var filters = document.querySelector(".filters");
    if (filters) {
        filters.hidden = false;
        var rows = document.querySelectorAll(".post-row[data-tags]");
        filters.addEventListener("click", function (event) {
            var button = event.target.closest("button");
            if (!button) return;
            filters.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b === button)); });
            var tag = button.getAttribute("data-tag");
            rows.forEach(function (row) {
                row.hidden = tag !== "all" && row.getAttribute("data-tags").split("|").indexOf(tag) < 0;
            });
        });
    }

    // Interactive collaboration track selector & copy buttons on project pages.
    var trackCards = Array.prototype.slice.call(document.querySelectorAll("[data-track-card]"));
    var mailBtn = document.getElementById("collab-mail-btn");
    var chipsBox = document.getElementById("collab-selected-chips");
    if (trackCards.length && mailBtn) {
        var TRACK_DETAILS = {
            "Ecosystem & Research Sponsorship": {
                short: "Ecosystem Sponsorship",
                bullet: "- AAAI-27 Montréal research sponsorship (Oral talk attribution, project page & developer showcase)"
            },
            "Compute & Scaling Partner": {
                short: "Compute & Scaling",
                bullet: "- GPU / inference compute partnership for follow-on multi-turn agentic runs & HF model/dataset badges"
            },
            "Applied Security & Evals": {
                short: "Applied Security & Evals",
                bullet: "- 18-variant multilingual guardrail/model evaluation, open-source eval integration, or Montréal technical briefing"
            }
        };
        var syncMail = function () {
            var chosen = trackCards.filter(function (c) { return c.getAttribute("aria-pressed") === "true"; });
            if (!chosen.length) {
                chosen = [trackCards[0]];
            }
            var keys = chosen.map(function (c) { return c.getAttribute("data-track-name"); });
            var shorts = keys.map(function (k) { return TRACK_DETAILS[k] ? TRACK_DETAILS[k].short : k; });
            var bullets = keys.map(function (k) { return TRACK_DETAILS[k] ? TRACK_DETAILS[k].bullet : "- " + k; });
            trackCards.forEach(function (c) {
                var on = c.getAttribute("aria-pressed") === "true";
                var badge = c.querySelector(".tier-check");
                if (badge) badge.textContent = on ? "Selected ✓" : "Select";
            });
            if (chipsBox) {
                while (chipsBox.firstChild) chipsBox.removeChild(chipsBox.firstChild);
                shorts.forEach(function (s) {
                    var chip = document.createElement("span");
                    chip.className = "track-chip";
                    chip.textContent = s;
                    chipsBox.appendChild(chip);
                });
            }
            var subjectTag = chosen.length === 3 ? "Research Sponsorship, Compute & Applied Security" : shorts.join(" + ");
            var subject = "AAAI-27 Research Partnership (" + subjectTag + ") — Lost in Injection";
            var body = "Hi Aman,\n\nCongrats on the AAAI-27 Oral in Montréal for Lost in Injection!\n\nWe'd love to explore collaborating across:\n"
                + bullets.join("\n")
                + "\n\nOrganization / Team: \nScope & timeline: \n\nBest,\n";
            mailBtn.href = "mailto:aman.behera.systems@gmail.com?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
        };
        trackCards.forEach(function (card) {
            card.setAttribute("role", "button");
            card.setAttribute("tabindex", "0");
            var toggleCard = function () {
                var now = card.getAttribute("aria-pressed") !== "true";
                card.setAttribute("aria-pressed", String(now));
                var anyOn = trackCards.some(function (c) { return c.getAttribute("aria-pressed") === "true"; });
                if (!anyOn) card.setAttribute("aria-pressed", "true");
                syncMail();
            };
            card.addEventListener("click", toggleCard);
            card.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleCard(); }
            });
        });
        syncMail();
    }

    document.querySelectorAll("[data-copy]").forEach(function (btn) {
        var orig = btn.textContent;
        btn.addEventListener("click", function () {
            var val = btn.getAttribute("data-copy");
            var target = val.charAt(0) === "#" ? document.querySelector(val) : null;
            var text = target ? target.textContent : val;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(function () {
                    btn.textContent = "Copied ✓";
                    setTimeout(function () { btn.textContent = orig; }, 1800);
                });
            }
        });
    });
})();
