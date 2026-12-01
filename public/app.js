(() => {
  'use strict';

  const prefersReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const escHtml = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* =========================================================
     Apple Design Engineering Physics & Input Modality Helpers
     ========================================================= */
  let lastInputWasKeyboard = false;
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) {
        lastInputWasKeyboard = true;
      }
    },
    true
  );
  document.addEventListener(
    'pointerdown',
    () => {
      lastInputWasKeyboard = false;
    },
    true
  );

  // Apple UIScrollView deceleration projection (px/s -> projected px offset)
  function project(velocity, deceleration = 0.998) {
    return ((velocity / 1000) * deceleration) / (1 - deceleration);
  }

  // Apple asymptotic rubber-band curve past a boundary
  function rubberband(overshoot, dim, coeff = 0.55) {
    const x = Math.abs(overshoot);
    if (!x || !dim) return 0;
    const damped = (1 - 1 / ((x * coeff) / dim + 1)) * dim;
    return overshoot < 0 ? -damped : damped;
  }

  // Interruptible damped spring with velocity handoff (stiffness = (2π / response)²)
  function animateSpring({
    from,
    to,
    velocity = 0,
    damping = 1.0,
    response = 0.35,
    precision = 0.25,
    onUpdate,
    onComplete,
  }) {
    const omega = (2 * Math.PI) / Math.max(0.05, response);
    const stiffness = omega * omega;
    const c = 2 * damping * omega;

    let value = from;
    let vel = velocity;
    let lastTime = performance.now();
    let rafId = 0;
    let stopped = false;

    function tick(now) {
      if (stopped) return;
      const dt = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const force = -stiffness * (value - to) - c * vel;
      vel += force * dt;
      value += vel * dt;

      if (Math.abs(to - value) <= precision && Math.abs(vel) <= precision * 8) {
        value = to;
        vel = 0;
        onUpdate(value);
        stopped = true;
        if (onComplete) onComplete();
        return;
      }

      onUpdate(value);
      rafId = requestAnimationFrame(tick);
    }

    onUpdate(value);
    rafId = requestAnimationFrame(tick);

    return {
      cancel() {
        stopped = true;
        if (rafId) cancelAnimationFrame(rafId);
      },
      getValue() {
        return value;
      },
      getVelocity() {
        return vel;
      },
    };
  }

  /* =========================================================
     0. Lightweight Conversion & Module-Interest Analytics Hook
        (Brief Section 7: industry visits, module interest, demo path)
     ========================================================= */
  function trackEvent(name, props = {}) {
    try {
      window.dispatchEvent(new CustomEvent('boat:analytics', { detail: { name, props, ts: Date.now() } }));
      if (typeof window.va === 'function') window.va('event', { name, data: props });
      if (typeof window.gtag === 'function') window.gtag('event', name, props);
    } catch {
      /* analytics must never block user interaction */
    }
  }

  if (window.location.pathname.startsWith('/solutions')) {
    trackEvent('industry_page_visit', { hash: window.location.hash || 'all' });
  } else if (window.location.pathname.startsWith('/modules')) {
    trackEvent('modules_directory_visit', {});
  }

  /* =========================================================
     1. Public Site Config (site-config.js)
     ========================================================= */
  const cfg = window.BOAT_SITE || {};
  if (cfg.appUrl) {
    document.querySelectorAll('.js-app-link').forEach((a) => {
      a.href = cfg.appUrl;
    });
  }
  const regionEl = document.getElementById('site-region');
  if (regionEl && cfg.region) regionEl.textContent = cfg.region;

  const yearEl = document.getElementById('footer-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const contactList = document.getElementById('public-contact-list');
  if (contactList && cfg.contact) {
    const items = [];
    const c = cfg.contact;
    if (c.phone) {
      const tel = c.phone.replace(/[^\d+]/g, '');
      items.push({ label: 'Phone', text: c.phone, href: `tel:${tel}` });
    }
    if (c.whatsapp) {
      const wa = c.whatsapp.replace(/\D/g, '');
      items.push({ label: 'WhatsApp', text: `+${wa}`, href: `https://wa.me/${wa}` });
    }
    if (c.email) items.push({ label: 'Enquiries', text: c.email, href: `mailto:${c.email}` });
    if (c.address) items.push({ label: 'Office', text: c.address });
    if (c.hours) items.push({ label: 'Hours', text: c.hours });

    if (items.length > 0) {
      contactList.innerHTML = '';
      items.forEach((it) => {
        const li = document.createElement('li');
        const strong = document.createElement('strong');
        strong.textContent = `${it.label}: `;
        li.appendChild(strong);
        if (it.href) {
          const a = document.createElement('a');
          a.href = it.href;
          if (it.href.startsWith('http')) {
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
          }
          a.textContent = it.text;
          li.appendChild(a);
        } else {
          li.appendChild(document.createTextNode(it.text));
        }
        contactList.appendChild(li);
      });
      contactList.hidden = false;
    }
  }

  /* =========================================================
     2. Sticky Header, Reading Progress Bar & Fluid Mobile Drawer
        (Interruptible Spring + 1:1 Pointer Drag-to-Dismiss)
     ========================================================= */
  const siteHeader = document.getElementById('site-header');
  const readingBar = document.getElementById('reading-bar');
  let scrollRaf = 0;

  function onScrollFrame() {
    scrollRaf = 0;
    const y = window.scrollY || 0;
    if (siteHeader) siteHeader.dataset.scrolled = y > 12 ? 'true' : 'false';
    if (readingBar) {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, y / max));
      readingBar.style.transform = `scaleX(${pct.toFixed(4)})`;
    }
  }

  window.addEventListener(
    'scroll',
    () => {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(onScrollFrame);
    },
    { passive: true }
  );
  onScrollFrame();

  const menuBtn = document.getElementById('menu-toggle');
  const drawer = document.getElementById('mobile-drawer');
  const menuIconPath = document.getElementById('menu-icon-path');

  if (menuBtn && drawer) {
    let drawerSpring = null;
    let drawerY = -48;
    let drawerOpen = false;
    let dragState = null;
    let suppressClickUntil = 0;

    const getDrawerTravel = () => Math.max(200, Math.min(440, drawer.offsetHeight || 320));

    const applyDrawerPose = (y, fadeRange = 48) => {
      drawerY = y;
      const clampedClosed = Math.min(0, y);
      const progress = Math.max(0, Math.min(1, 1 + clampedClosed / Math.max(1, fadeRange)));
      drawer.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      drawer.style.opacity = progress.toFixed(3);
    };

    function setDrawerOpen(open, { velocity = 0, immediate = false, fromDrag = false } = {}) {
      const wasHidden = drawer.hidden;
      const prevVel = drawerSpring ? drawerSpring.getVelocity() : 0;
      const liveY = drawerSpring ? drawerSpring.getValue() : drawerY;
      if (drawerSpring) {
        drawerSpring.cancel();
        drawerSpring = null;
      }

      drawerOpen = open;
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (menuIconPath) {
        menuIconPath.setAttribute('d', open ? 'M5 5L15 15M15 5L5 15' : 'M3 6H17M3 10H17M3 14H17');
      }

      if (open && wasHidden) {
        drawer.hidden = false;
      }
      drawer.dataset.open = String(open);

      const travel = getDrawerTravel();
      const sheetDrop = 48;
      const fadeRange = fromDrag ? travel : sheetDrop;
      const targetY = open ? 0 : -(fromDrag ? travel : sheetDrop);

      if (immediate || prefersReducedMotion()) {
        applyDrawerPose(open ? 0 : -sheetDrop, sheetDrop);
        drawer.style.opacity = open ? '1' : '0';
        if (!open) drawer.hidden = true;
        return;
      }

      const fromY = open && wasHidden ? -sheetDrop : liveY;
      const handoffVel = fromDrag ? velocity : prevVel;

      drawerSpring = animateSpring({
        from: fromY,
        to: targetY,
        velocity: handoffVel,
        damping: fromDrag && Math.abs(handoffVel) > 60 ? 0.94 : 1.0,
        response: open ? 0.28 : 0.22,
        precision: 0.35,
        onUpdate: (val) => applyDrawerPose(val, fadeRange),
        onComplete: () => {
          drawerSpring = null;
          if (!drawerOpen) {
            drawer.hidden = true;
            drawerY = -sheetDrop;
          } else {
            drawerY = 0;
            drawer.style.transform = 'translate3d(0, 0, 0)';
            drawer.style.opacity = '1';
          }
        },
      });
    }

    // Initialize closed state cleanly
    drawer.style.transform = 'translate3d(0, -48px, 0)';
    drawer.style.opacity = '0';

    menuBtn.addEventListener('click', () => {
      setDrawerOpen(!drawerOpen, { immediate: lastInputWasKeyboard });
    });

    drawer.addEventListener(
      'click',
      (e) => {
        if (performance.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );

    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setDrawerOpen(false));
    });

    // 1:1 Pointer Events upward drag-to-dismiss with Apple rubber-banding & momentum projection
    drawer.addEventListener('pointerdown', (e) => {
      if (!drawerOpen || e.button !== 0 || prefersReducedMotion()) return;
      if (drawerSpring) {
        drawerSpring.cancel();
        drawerSpring = null;
      }
      dragState = {
        pointerId: e.pointerId,
        startY: e.clientY,
        baseY: drawerY,
        lastY: e.clientY,
        lastTime: performance.now(),
        velocityY: 0,
        dragging: false,
      };
    });

    drawer.addEventListener('pointermove', (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dy = e.clientY - dragState.startY;

      if (!dragState.dragging) {
        if (Math.abs(dy) < 7) return;
        // Let inner scroll work naturally if user is scrolled down inside drawer
        if (drawer.scrollTop > 0 && dy > 0) {
          dragState = null;
          return;
        }
        dragState.dragging = true;
        try { drawer.setPointerCapture(e.pointerId); } catch {}
      }

      const now = performance.now();
      const dt = Math.max(0.004, (now - dragState.lastTime) / 1000);
      const instantVel = (e.clientY - dragState.lastY) / dt;
      dragState.velocityY = dragState.velocityY * 0.6 + instantVel * 0.4;
      dragState.lastY = e.clientY;
      dragState.lastTime = now;

      const rawY = dragState.baseY + dy;
      const travel = getDrawerTravel();
      const visualY = rawY > 0 ? rubberband(rawY, 180, 0.55) : Math.max(-travel, rawY);
      applyDrawerPose(visualY, travel);
    });

    const endDrawerDrag = (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const wasDragging = dragState.dragging;
      const vy = dragState.velocityY;
      dragState = null;
      try {
        if (drawer.hasPointerCapture(e.pointerId)) drawer.releasePointerCapture(e.pointerId);
      } catch {}

      if (!wasDragging) return;
      suppressClickUntil = performance.now() + 250;
      const travel = getDrawerTravel();
      const projectedEnd = drawerY + project(vy, 0.998);
      const shouldClose = projectedEnd < -Math.max(48, travel * 0.3) || drawerY < -travel * 0.4;
      setDrawerOpen(!shouldClose, { velocity: vy, fromDrag: true });
    };

    drawer.addEventListener('pointerup', endDrawerDrag);
    drawer.addEventListener('pointercancel', endDrawerDrag);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false, { immediate: true });
        menuBtn.focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (drawerOpen && !drawer.contains(e.target) && !menuBtn.contains(e.target)) {
        setDrawerOpen(false);
      }
    });
  }

  /* =========================================================
     3. Hero Auto-Sizing Kinetic Word Pill (Critically Damped Spring)
     ========================================================= */
  const wordPill = document.getElementById('hero-word-pill');
  const wordSizer = document.getElementById('hero-word-sizer');
  const wordStage = document.getElementById('hero-word-stage');
  const HERO_WORDS = [
    'operations',
    'SACCO',
    'school',
    'pharmacy',
    'hotel & lodge',
    'retail shop',
    'microfinance',
    'clinic',
    'factory',
    'VSLA group',
    'accounting firm',
  ];

  if (wordPill && wordSizer && wordStage) {
    let wordIdx = 0;
    let wordTimer = null;
    let heroInView = true;
    let widthSpring = null;
    let currentPillWidth = 0;

    const measurePillWidth = (text) => {
      wordSizer.textContent = text;
      const textWidth = wordSizer.getBoundingClientRect().width;
      const cs = window.getComputedStyle(wordPill);
      const chromeX =
        parseFloat(cs.paddingLeft || '0') +
        parseFloat(cs.paddingRight || '0') +
        parseFloat(cs.borderLeftWidth || '0') +
        parseFloat(cs.borderRightWidth || '0');
      const maxAllowed = Math.max(120, window.innerWidth - 32);
      return Math.min(maxAllowed, Math.ceil(textWidth + chromeX + 2));
    };

    const setPillWidth = (targetWidth, { instant = false } = {}) => {
      const prevVel = widthSpring ? widthSpring.getVelocity() : 0;
      const fromWidth = widthSpring ? widthSpring.getValue() : currentPillWidth || targetWidth;
      if (widthSpring) {
        widthSpring.cancel();
        widthSpring = null;
      }

      if (instant || prefersReducedMotion() || Math.abs(targetWidth - fromWidth) < 0.5) {
        currentPillWidth = targetWidth;
        wordPill.style.width = `${targetWidth}px`;
        return;
      }

      widthSpring = animateSpring({
        from: fromWidth,
        to: targetWidth,
        velocity: prevVel,
        damping: 1.0,
        response: 0.42,
        precision: 0.15,
        onUpdate: (w) => {
          currentPillWidth = w;
          wordPill.style.width = `${w.toFixed(2)}px`;
        },
        onComplete: () => {
          currentPillWidth = targetWidth;
          wordPill.style.width = `${targetWidth}px`;
          widthSpring = null;
        },
      });
    };

    const syncCurrentWidth = ({ instant = false } = {}) => {
      const currentText = HERO_WORDS[wordIdx] || 'operations';
      setPillWidth(measurePillWidth(currentText), { instant });
    };

    syncCurrentWidth({ instant: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => syncCurrentWidth({ instant: true }));
    }
    window.addEventListener('resize', () => syncCurrentWidth({ instant: true }));

    const stepHeroWord = () => {
      if (document.hidden || !heroInView) return;

      wordIdx = (wordIdx + 1) % HERO_WORDS.length;
      const nextWord = HERO_WORDS[wordIdx];

      // Prune any already-leaving spans to prevent DOM accumulation
      wordStage.querySelectorAll('.keyframe-word.is-leaving').forEach((el) => el.remove());

      const currentEl = wordStage.querySelector('.keyframe-word');
      const nextWidth = measurePillWidth(nextWord);
      setPillWidth(nextWidth);

      if (currentEl) {
        currentEl.classList.remove('is-current', 'is-entering');
        currentEl.classList.add('is-leaving');
        setTimeout(() => currentEl.remove(), prefersReducedMotion() ? 220 : 280);
      }

      const incoming = document.createElement('span');
      incoming.className = 'keyframe-word is-current is-entering';
      incoming.textContent = nextWord;
      wordStage.appendChild(incoming);
    };

    const scheduleNext = () => {
      clearTimeout(wordTimer);
      const dwell = prefersReducedMotion() ? 2700 : 2400;
      wordTimer = setTimeout(() => {
        stepHeroWord();
        scheduleNext();
      }, dwell);
    };

    if ('IntersectionObserver' in window) {
      const heroObs = new IntersectionObserver(
        (entries) => {
          heroInView = entries.some((e) => e.isIntersecting);
          if (heroInView && !document.hidden) scheduleNext();
          else clearTimeout(wordTimer);
        },
        { threshold: 0.1 }
      );
      heroObs.observe(wordPill);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        clearTimeout(wordTimer);
        if (widthSpring) {
          widthSpring.cancel();
          widthSpring = null;
        }
      } else if (heroInView) {
        syncCurrentWidth({ instant: true });
        scheduleNext();
      }
    });

    scheduleNext();
  }

  /* =========================================================
     Legacy Anchor Redirects to Dedicated Pages (/book, /platform, /packages)
     ========================================================= */
  if (window.location.pathname === '/' || window.location.pathname === '/index.html') {
    const h = window.location.hash;
    const qs = window.location.search || '';
    if (h === '#book') {
      window.location.replace(`/book${qs}`);
      return;
    }
    if (h === '#platform') {
      window.location.replace(`/platform${qs}`);
      return;
    }
    if (h === '#packages') {
      window.location.replace(`/packages${qs}`);
      return;
    }
  }

  /* =========================================================
     4. Interactive Role Switcher & Approval Preview (/platform)
     ========================================================= */
  const ROLES = {
    teller: {
      title: 'Teller & loan officer view',
      desc: 'Opens the morning till, records member savings, pays withdrawals, and prepares loan files without permission to edit posted management accounts.',
    },
    bursar: {
      title: 'School bursar & teacher view',
      desc: 'Bills class fees, applies bursaries, prints parent receipts, and tracks petty cash and Vote Book spending while keeping school books tidy.',
    },
    cashier: {
      title: 'Cashier & front-desk view',
      desc: 'Signs in with a quick PIN to ring shop sales, scan barcodes, check in hotel guests, or bill clinic and pharmacy items.',
    },
    production: {
      title: 'Storekeeper & factory view',
      desc: 'Approves store requests, counts shelf stock, and tracks raw materials through work orders, job cards, and quality checks.',
    },
    accountant: {
      title: 'Owner, manager & accountant view',
      desc: 'Approves purchases and loans, matches cash and bank balances, and reads live daily profit, trial balances, and financial statements.',
    },
  };

  const roleBtns = document.querySelectorAll('.role-btn');
  const roleBox = document.querySelector('.role-outcome-box');
  const roleTitle = document.getElementById('role-title');
  const roleDesc = document.getElementById('role-desc');
  let roleSwapTimer = null;

  roleBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const info = ROLES[btn.dataset.role];
      if (!info) return;
      roleBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));

      const applyRole = () => {
        if (roleTitle) roleTitle.textContent = info.title;
        if (roleDesc) roleDesc.textContent = info.desc;
      };

      clearTimeout(roleSwapTimer);
      if (!roleBox || prefersReducedMotion() || e.detail === 0 || lastInputWasKeyboard) {
        if (roleBox) roleBox.dataset.swapping = 'false';
        applyRole();
      } else {
        roleBox.dataset.swapping = 'true';
        roleSwapTimer = setTimeout(() => {
          applyRole();
          requestAnimationFrame(() => {
            roleBox.dataset.swapping = 'false';
          });
        }, 85);
      }

      trackEvent('role_preview_click', { role: btn.dataset.role });
    });
  });

  const approveBtn = document.getElementById('demo-approve-btn');
  const poSub = document.getElementById('po-status-sub');
  if (approveBtn && poSub) {
    approveBtn.addEventListener('click', () => {
      const next = approveBtn.dataset.approved !== 'true';
      approveBtn.dataset.approved = String(next);
      if (next) {
        approveBtn.textContent = 'Approved · Tap to undo';
        poSub.textContent = 'Manager sign-off saved in the activity log and posted to supplier accounts.';
      } else {
        approveBtn.textContent = 'Test manager sign-off';
        poSub.textContent = 'Prepared by storekeeper. Waiting for manager sign-off before cash leaves.';
      }
    });
  }

  /* =========================================================
     5. Interactive 9-Industry Daily Example Preview (#try-sector)
     ========================================================= */
  const INDUSTRIES = {
    sacco: {
      winTitle: 'SACCO daily example',
      badge: 'Live books',
      headline: 'No more missing passbook entries or end-of-day cash confusion.',
      desc: 'Keep member savings, fixed deposits, loan approvals, repayments, and teller cashbooks in one calm workspace where each worker only touches what their role allows.',
      rows: [
        ['1. Member saves UGX 200,000', 'Teller records deposit and prints member receipt', 'Saved'],
        ['2. Loan approved by manager', 'Repayment dates and overdue balances tracked', 'Checked'],
        ['3. Closing time till check', 'Cash in drawer matches the SACCO ledger', 'Balanced'],
      ],
      orgType: 'SACCO',
      orgSize: '501–2,500 members',
      pkg: 'SACCO or MFI core',
      btnText: 'Book a SACCO demo',
      guideText: 'See SACCO details',
      guideHref: '/solutions#sacco',
    },
    school: {
      winTitle: 'School bursar example',
      badge: 'Clear balances',
      headline: 'Know which student cleared fees without flipping through receipt books.',
      desc: 'Bill term fees by class, apply bursaries cleanly, issue numbered parent receipts, and keep petty cash and Vote Book spending crystal clear for school heads.',
      rows: [
        ['1. Parent pays UGX 450,000 fees', 'Receipt printed and student balance drops right away', 'Receipted'],
        ['2. Bursar checks P.5 class list', 'Unpaid fee balances shown clearly on one screen', 'Clear'],
        ['3. Kitchen buys food from petty cash', 'Vote Book budget and school accounts updated', 'Balanced'],
      ],
      orgType: 'School',
      orgSize: '301–800 students',
      pkg: 'School finance',
      btnText: 'Book a school demo',
      guideText: 'See school details',
      guideHref: '/solutions#school',
    },
    retail: {
      winTitle: 'Hardware & wholesale example',
      badge: 'Live stock',
      headline: 'Every bag and carton out the door is remembered.',
      desc: 'Ring fast counter sales, know what is left on the shelf at any hour, track credit customers, and see your real profit every evening.',
      rows: [
        ['1. Sold 5 bags cement · UGX 175,000', 'Barcode scanned or tapped at the counter', 'Recorded'],
        ['2. Shelf count updates right away', '42 bags left in the store, zero manual counting', 'Stock live'],
        ['3. Evening cash & profit check', 'Sales, credit owed, and expenses added up for you', 'Profit clear'],
      ],
      orgType: 'Retail & wholesale',
      orgSize: '1–10 people',
      pkg: 'Sales and service',
      btnText: 'Book a shop demo',
      guideText: 'See shop details',
      guideHref: '/solutions#retail',
    },
    clinic: {
      winTitle: 'Clinic & pharmacy example',
      badge: 'Patient & stock',
      headline: 'Never run out of essential medicine by surprise.',
      desc: 'Connect patient visits, lab requests, and pharmacy counter sales so medicine stock and daily clinic money always match.',
      rows: [
        ['1. Patient visit & lab test logged', 'Consultation and lab charges added cleanly', 'Logged'],
        ['2. Dispensed 6 packs Panadol', 'Medicine shelf stock drops automatically', '34 left'],
        ['3. End-of-day clinic summary', 'Daily cash, supplier bills, and revenue reconciled', 'Balanced'],
      ],
      orgType: 'Clinic & pharmacy',
      orgSize: '11–50 people',
      pkg: 'Sales and service',
      btnText: 'Book a clinic demo',
      guideText: 'See clinic details',
      guideHref: '/solutions#clinic',
    },
    hotel: {
      winTitle: 'Hotel & lodge example',
      badge: 'Guest bills',
      headline: 'Closing time, and no room meal or drink is forgotten.',
      desc: 'Link front desk check-ins, restaurant and bar orders, kitchen stock, and guest payments straight into your daily books.',
      rows: [
        ['1. Room 12 orders dinner & drinks', 'Added straight onto the guest bill from the bar POS', 'On bill'],
        ['2. Kitchen & bar stock deducted', 'Store balances update as orders leave the kitchen', 'Tracked'],
        ['3. Guest checks out & pays', 'Front desk cash and daily accounts match cleanly', 'Balanced'],
      ],
      orgType: 'Hotel & lodge',
      orgSize: '11–50 people',
      pkg: 'Hospitality operations',
      btnText: 'Book a hospitality demo',
      guideText: 'See hospitality details',
      guideHref: '/solutions#hotel',
    },
    mfi: {
      winTitle: 'Microfinance example',
      badge: 'Loan control',
      headline: 'Spot late repayments early and keep your loan book healthy.',
      desc: 'Follow every borrower from loan application and manager approval to release, collections, and portfolio reports.',
      rows: [
        ['1. Borrower applies for UGX 3M', 'Repayment schedule prepared with product rules', 'Assessed'],
        ['2. Manager approves release', 'Disbursement posted straight to the loan ledger', 'Released'],
        ['3. Weekly collections & arrears', 'Due dates, late borrowers, and risk visible fast', 'Tracked'],
      ],
      orgType: 'Microfinance (MFI)',
      orgSize: 'Up to 500 members',
      pkg: 'SACCO or MFI core',
      btnText: 'Book a microfinance demo',
      guideText: 'See microfinance details',
      guideHref: '/solutions#microfinance',
    },
    manufacturing: {
      winTitle: 'Factory & workshop example',
      badge: 'Batch cost',
      headline: 'Know what every batch truly costs you to produce.',
      desc: 'Track raw materials from the store through work orders, job cards, and quality checks right into finished stock and unit costs.',
      rows: [
        ['1. Raw materials issued to floor', 'Batch formula and job card guide the workers', 'Started'],
        ['2. Finished batch passes check', 'Completed goods added to warehouse stock', 'Verified'],
        ['3. True unit cost calculated', 'Material and production costs flow into your books', 'Costed'],
      ],
      orgType: 'Manufacturing',
      orgSize: '51–200 people',
      pkg: 'Production operations',
      btnText: 'Book a factory demo',
      guideText: 'See factory details',
      guideHref: '/solutions#manufacturing',
    },
    vsla: {
      winTitle: 'VSLA group example',
      badge: 'Group trust',
      headline: 'Clear meeting records that every group member can trust.',
      desc: 'Record weekly savings, wallet balances, and group loans cleanly so nobody argues over handwritten totals.',
      rows: [
        ['1. Weekly meeting savings collected', 'Every member contribution saved cleanly', 'Recorded'],
        ['2. Short group loan issued', 'Loan balance and due date tracked clearly', 'Tracked'],
        ['3. Simple meeting summary', 'Total box cash and member shares match', 'Clear'],
      ],
      orgType: 'VSLA group',
      orgSize: 'Up to 500 members',
      pkg: 'SACCO or MFI core',
      btnText: 'Book a VSLA demo',
      guideText: 'See VSLA details',
      guideHref: '/solutions#vsla',
    },
    practice: {
      winTitle: 'Accounting firm example',
      badge: 'Client books',
      headline: 'Keep every client workspace, task, and bill neatly separated.',
      desc: 'Manage multiple client books, missing document checklists, bank reconciliations, annual accounts, and firm billing from one login.',
      rows: [
        ['1. Client checklist & tasks set', 'Missing receipts and review items tracked clearly', 'Organized'],
        ['2. Bank reconciliation & accounts', 'Client books reviewed and annual accounts prepared', 'Reviewed'],
        ['3. Staff time & firm invoice', 'Hours and expenses turned into a clean client bill', 'Billed'],
      ],
      orgType: 'Accounting practice',
      orgSize: '11–50 people',
      pkg: 'Client & multi-organization',
      btnText: 'Book a firm demo',
      guideText: 'See firm details',
      guideHref: '/solutions#practice',
    },
  };

  const indTabs = document.querySelectorAll('.ind-tab');
  const quickChips = document.querySelectorAll('[data-jump-industry]');
  const indStage = document.getElementById('industry-stage');

  /* =========================================================
     6. Endowed Progress Form Helper & Pre-Fill Engine
     ========================================================= */
  const form = document.getElementById('demo-form');
  const progressFill = document.getElementById('form-progress-fill');
  const progressPct = document.getElementById('form-progress-pct');
  const progressText = document.getElementById('form-progress-text');

  function updateFormProgress() {
    if (!form || !progressFill || !progressPct) return;
    const watched = ['name', 'organization', 'organizationType', 'organizationSize', 'email', 'phone'];
    let filled = 0;
    watched.forEach((k) => {
      const v = (form.elements.namedItem(k)?.value || '').trim();
      if (v) filled += 1;
    });
    const pct = Math.min(100, Math.round(25 + (filled / watched.length) * 75));
    progressFill.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
    progressPct.textContent = `${pct}% ready`;
    if (progressText) {
      if (pct >= 100) progressText.textContent = 'All required details ready to send';
      else if (pct >= 50) progressText.textContent = 'Almost done · Add your contact details';
      else progressText.textContent = 'Quick demo request · Takes under 1 minute';
    }
  }

  function applyPrefill({ orgType, orgSize, pkg }) {
    const typeEl = document.getElementById('f-org-type');
    const sizeEl = document.getElementById('f-org-size');
    const pkgEl = document.getElementById('f-package');

    if (typeEl && orgType) typeEl.value = orgType;
    if (sizeEl && orgSize) sizeEl.value = orgSize;
    if (pkgEl && pkg) pkgEl.value = pkg;
    updateFormProgress();
  }

  function buildBookHref({ orgType = '', orgSize = '', pkg = '' }) {
    const q = new URLSearchParams();
    if (orgType) q.set('org', orgType);
    if (orgSize) q.set('size', orgSize);
    if (pkg) q.set('pkg', pkg);
    const s = q.toString();
    return s ? `/book?${s}` : '/book';
  }

  let indSwapTimer = null;

  function activateIndustry(key, { scroll = false, userInitiated = false, immediate = false } = {}) {
    const item = INDUSTRIES[key];
    if (!item || !indStage) return;

    indTabs.forEach((t) => {
      const active = t.dataset.ind === key;
      t.setAttribute('aria-selected', String(active));
      t.setAttribute('tabindex', active ? '0' : '-1');
    });
    quickChips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.jumpIndustry === key)));

    const render = () => {
      const winTitle = document.getElementById('ind-win-title');
      const winBadge = document.getElementById('ind-win-badge');
      const rowsEl = document.getElementById('ind-rows');
      const headEl = document.getElementById('ind-headline');
      const descEl = document.getElementById('ind-desc');
      const demoBtn = document.getElementById('ind-demo-btn');
      const guideLink = document.getElementById('ind-guide-link');

      if (winTitle) winTitle.textContent = item.winTitle;
      if (winBadge) winBadge.textContent = item.badge;
      if (headEl) headEl.textContent = item.headline;
      if (descEl) descEl.textContent = item.desc;
      if (rowsEl) {
        rowsEl.innerHTML = item.rows
          .map(
            ([main, sub, val]) => `
            <div class="ind-ledger-row">
              <div>
                <span class="ind-row-main">${escHtml(main)}</span>
                <span class="ind-row-sub">${escHtml(sub)}</span>
              </div>
              <span class="ind-row-val">${escHtml(val)}</span>
            </div>`
          )
          .join('');
      }
      if (demoBtn) {
        demoBtn.textContent = item.btnText;
        demoBtn.href = buildBookHref(item);
        demoBtn.dataset.orgType = item.orgType;
        demoBtn.dataset.orgSize = item.orgSize;
        demoBtn.dataset.package = item.pkg;
      }
      if (guideLink) {
        guideLink.textContent = item.guideText;
        guideLink.href = item.guideHref;
      }
    };

    clearTimeout(indSwapTimer);
    if (immediate || prefersReducedMotion() || lastInputWasKeyboard) {
      indStage.dataset.swapping = 'false';
      render();
    } else {
      indStage.dataset.swapping = 'true';
      indSwapTimer = setTimeout(() => {
        render();
        requestAnimationFrame(() => {
          indStage.dataset.swapping = 'false';
        });
      }, 95);
    }

    if (userInitiated) {
      try { sessionStorage.setItem('boat_selected_industry', key); } catch {}
      applyPrefill({ orgType: item.orgType, orgSize: item.orgSize, pkg: item.pkg });
      trackEvent('industry_select', { industry: key });
    }

    if (scroll) {
      document.getElementById('try-sector')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }

  const indTabList = Array.from(indTabs);
  indTabList.forEach((tab, idx) => {
    tab.setAttribute('tabindex', tab.getAttribute('aria-selected') === 'true' ? '0' : '-1');
    tab.addEventListener('click', (e) => {
      if (tab.getAttribute('aria-selected') !== 'true') {
        activateIndustry(tab.dataset.ind, { userInitiated: true, immediate: e.detail === 0 });
      }
    });
    tab.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % indTabList.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + indTabList.length) % indTabList.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = indTabList.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        const nextTab = indTabList[nextIdx];
        nextTab.focus();
        activateIndustry(nextTab.dataset.ind, { userInitiated: true, immediate: true });
      }
    });
  });

  quickChips.forEach((chip) => {
    chip.addEventListener('click', (e) => {
      activateIndustry(chip.dataset.jumpIndustry, { scroll: true, userInitiated: true, immediate: e.detail === 0 });
    });
  });

  // Restore remembered industry across pages (including prefilling /book)
  try {
    const savedInd = sessionStorage.getItem('boat_selected_industry');
    if (savedInd && INDUSTRIES[savedInd]) {
      activateIndustry(savedInd, { scroll: false, userInitiated: false, immediate: true });
      const it = INDUSTRIES[savedInd];
      applyPrefill({ orgType: it.orgType, orgSize: it.orgSize, pkg: it.pkg });
    }
  } catch {}

  document.querySelectorAll('.js-prefill-org').forEach((el) => {
    el.addEventListener('click', () => {
      applyPrefill({
        orgType: el.dataset.orgType,
        orgSize: el.dataset.orgSize,
        pkg: el.dataset.package,
      });
      trackEvent('package_or_solution_cta', {
        orgType: el.dataset.orgType || '',
        pkg: el.dataset.package || '',
      });
    });
  });

  const params = new URLSearchParams(window.location.search);
  if (params.has('org') || params.has('size') || params.has('pkg')) {
    applyPrefill({
      orgType: params.get('org') || '',
      orgSize: params.get('size') || '',
      pkg: params.get('pkg') || '',
    });
  }

  const orgTypeSelect = document.getElementById('f-org-type');
  const orgSizeSelect = document.getElementById('f-org-size');
  if (orgTypeSelect && orgSizeSelect) {
    orgTypeSelect.addEventListener('change', () => {
      const t = orgTypeSelect.value;
      const cur = orgSizeSelect.value;
      const memberOrgs = ['SACCO', 'Microfinance (MFI)', 'VSLA group'];
      if (t === 'School' && (!cur || !cur.includes('students'))) {
        orgSizeSelect.value = '301–800 students';
      } else if (memberOrgs.includes(t) && (!cur || !cur.includes('members'))) {
        orgSizeSelect.value = t === 'SACCO' ? '501–2,500 members' : 'Up to 500 members';
      } else if (t && t !== 'School' && !memberOrgs.includes(t) && (cur.includes('students') || cur.includes('members'))) {
        orgSizeSelect.value = t === 'Small business' || t === 'Retail & wholesale' ? '1–10 people' : '11–50 people';
      }
      updateFormProgress();
    });
  }

  /* =========================================================
     7. CMS Feature Sync & Searchable Modules Directory (/modules)
     ========================================================= */
  const modSearch = document.getElementById('mod-search');
  const modFilterBtns = document.querySelectorAll('[data-mod-cat]');
  const modGrid = document.getElementById('mod-dir-grid');
  const modEmpty = document.getElementById('mod-dir-empty');
  let modCards = Array.from(document.querySelectorAll('#mod-dir-grid .mod-card'));
  let activeModCat = 'all';

  function filterModules() {
    if (!modCards.length) return;
    const q = (modSearch?.value || '').trim().toLowerCase();
    let shown = 0;
    modCards.forEach((card) => {
      const cats = (card.dataset.cat || '').split(/\s+/);
      const hay = `${card.textContent || ''} ${card.dataset.keywords || ''}`.toLowerCase();
      const catOk = activeModCat === 'all' || cats.includes(activeModCat);
      const qOk = !q || hay.includes(q);
      const match = catOk && qOk;
      card.hidden = !match;
      if (match) shown += 1;
    });
    if (modEmpty) modEmpty.hidden = shown > 0;
  }

  if (modSearch) {
    modSearch.addEventListener('input', filterModules);
    modSearch.addEventListener('change', () => {
      if (modSearch.value.trim()) trackEvent('module_search', { query: modSearch.value.trim() });
    });
  }
  modFilterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeModCat = btn.dataset.modCat || 'all';
      modFilterBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      filterModules();
      trackEvent('module_category_filter', { category: activeModCat });
    });
  });

  // Live CMS sync: reveal/hide gated features across all pages and update /modules cards
  fetch('/api/cms')
    .then((r) => (r.ok ? r.json() : null))
    .then((cms) => {
      if (!cms || !cms.ok) return;
      const flags = cms.flags || {};

      document.querySelectorAll('[data-cms-feature]').forEach((el) => {
        const key = el.getAttribute('data-cms-feature');
        el.hidden = !flags[key];
      });

      if (modGrid && Array.isArray(cms.features)) {
        const hasCompliance = cms.features.some((f) =>
          String(f.category || '').split(/\s+/).includes('compliance')
        );
        const compPill = document.querySelector('[data-cms-cat-pill="compliance"]');
        if (compPill) compPill.hidden = !hasCompliance;

        if (modSearch) {
          modSearch.placeholder = flags['compliance-efris']
            ? 'Search e.g. EFRIS, teller, school fees, stock, payroll...'
            : 'Search e.g. teller, school fees, stock, barcode, payroll...';
        }

        modGrid.innerHTML = cms.features
          .map((f) => {
            const href = buildBookHref({ orgType: f.ctaOrg || '', pkg: f.ctaPkg || '' });
            return `
            <article class="mod-card" data-feature-id="${escHtml(f.id)}" data-cat="${escHtml(f.category || 'operations')}" data-keywords="${escHtml(f.keywords || '')}">
              <span class="pill-tag" style="align-self:flex-start">${escHtml(f.badge || 'Module')}</span>
              <h2 class="mod-title">${escHtml(f.title)}</h2>
              <p>${escHtml(f.summary)}</p>
              <a class="mod-meta" href="${escHtml(href)}" style="text-decoration:underline">Include in demo</a>
            </article>`;
          })
          .join('');

        modCards = Array.from(modGrid.querySelectorAll('.mod-card'));
        filterModules();
      }
    })
    .catch(() => {
      /* Static HTML already defaults to EFRIS and Communications safely hidden */
    });

  /* =========================================================
     8. Smooth Interruptible Live-Height FAQ Accordion
     ========================================================= */
  document.querySelectorAll('details.faq-item').forEach((details) => {
    const summary = details.querySelector('summary');
    const body = details.querySelector('.faq-body');
    if (!summary || !body) return;
    let anim = null;
    let isClosing = false;

    summary.addEventListener('click', (e) => {
      if (prefersReducedMotion() || !body.animate || e.detail === 0 || lastInputWasKeyboard) {
        if (anim) {
          anim.cancel();
          anim = null;
        }
        isClosing = false;
        return;
      }
      e.preventDefault();

      const liveH = body.getBoundingClientRect().height;
      const liveOpacity = parseFloat(window.getComputedStyle(body).opacity || '1');
      if (anim) {
        anim.cancel();
        anim = null;
      }

      const shouldOpen = !details.open || isClosing;
      if (shouldOpen) {
        isClosing = false;
        details.open = true;
        const endH = body.scrollHeight;
        const startH = liveH > 0 ? Math.min(liveH, endH) : 0;
        const startOp = liveH > 0 ? liveOpacity : 0;
        anim = body.animate(
          [
            { height: `${startH}px`, opacity: startOp },
            { height: `${endH}px`, opacity: 1 },
          ],
          { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
        );
        anim.onfinish = () => {
          anim = null;
        };
      } else {
        isClosing = true;
        const startH = liveH > 0 ? liveH : body.scrollHeight;
        anim = body.animate(
          [
            { height: `${startH}px`, opacity: liveOpacity },
            { height: '0px', opacity: 0 },
          ],
          { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
        );
        anim.onfinish = () => {
          details.open = false;
          isClosing = false;
          anim = null;
        };
      }
    });
  });

  /* =========================================================
     9. Demo Booking Form Validation & Submission (#book)
     ========================================================= */
  const VALID_ORG_TYPES = [
    'SACCO',
    'Microfinance (MFI)',
    'School',
    'Hotel & lodge',
    'Retail & wholesale',
    'Manufacturing',
    'Clinic & pharmacy',
    'VSLA group',
    'Accounting practice',
    'Small business',
    'Medium-sized business',
    'Large organization',
  ];

  const VALID_ORG_SIZES = [
    '1–10 people',
    '11–50 people',
    '51–200 people',
    '201+ people',
    'Up to 300 students',
    '301–800 students',
    '801–1,500 students',
    '1,501+ students',
    'Up to 500 members',
    '501–2,500 members',
    '2,501+ members',
  ];

  const startedInput = document.getElementById('f-started');
  const dateInput = document.getElementById('f-date');
  const errorBanner = document.getElementById('form-error-banner');
  const submitBtn = document.getElementById('submit-demo-btn');
  const submitLabel = document.getElementById('submit-btn-label');
  const successPanel = document.getElementById('booking-success');
  const bookAnotherBtn = document.getElementById('book-another-btn');
  const copyRefBtn = document.getElementById('copy-ref-btn');
  const copyChipLabel = document.getElementById('copy-chip-label');

  function eatDateISO(offsetDays = 0) {
    const d = new Date(Date.now() + 3 * 3600 * 1000 + offsetDays * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }

  if (startedInput) startedInput.value = String(Date.now());
  if (dateInput) {
    dateInput.min = eatDateISO(0);
    dateInput.max = eatDateISO(365);
    if (!dateInput.value) dateInput.value = eatDateISO(1);
  }

  const validators = {
    name: (v) => (v.trim().length >= 2 && v.trim().length <= 100 ? '' : 'Please enter your full name.'),
    organization: (v) =>
      v.trim().length >= 2 && v.trim().length <= 150 ? '' : 'Please enter your organization name.',
    organizationType: (v) => (VALID_ORG_TYPES.includes(v) ? '' : 'Please choose your industry.'),
    organizationSize: (v) => (VALID_ORG_SIZES.includes(v) ? '' : 'Please choose your organization size.'),
    email: (v) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) && v.trim().length <= 254
        ? ''
        : 'Please enter a valid email address.',
    phone: (v) => {
      const clean = v.trim();
      const digits = clean.replace(/\D/g, '');
      return /^[+\d\s().-]+$/.test(clean) && digits.length >= 9 && digits.length <= 15
        ? ''
        : 'Please enter a valid phone number, e.g. +256 7XX XXX XXX.';
    },
    preferredDate: (v) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Please choose a demo date.';
      if (v < eatDateISO(0)) return 'Please choose today or a future date.';
      if (v > eatDateISO(365)) return 'Please choose a date within the next 12 months.';
      return '';
    },
    message: (v) => {
      if (v.length > 1800) return 'Please keep your notes under 1,800 characters.';
      if ((v.match(/https?:\/\//gi) || []).length > 2) return 'Please remove web links from your message.';
      return '';
    },
  };

  function setFieldState(name, msg, { shake = false } = {}) {
    const errEl = form?.querySelector(`[data-err-for="${name}"]`);
    const control = form?.elements?.namedItem(name);
    const wrapper = control?.closest?.('.field');
    const val = (control?.value || '').trim();

    if (errEl) errEl.textContent = msg || '';
    if (wrapper) {
      wrapper.dataset.invalid = msg ? 'true' : 'false';
      wrapper.dataset.valid = !msg && val.length > 0 && name !== 'message' ? 'true' : 'false';
      if (shake && msg && !prefersReducedMotion()) {
        wrapper.dataset.shake = 'false';
        void wrapper.offsetWidth;
        wrapper.dataset.shake = 'true';
        setTimeout(() => { wrapper.dataset.shake = 'false'; }, 280);
      }
    }
    if (control && control.setAttribute) {
      if (msg) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    }
  }

  if (form) {
    updateFormProgress();

    form.addEventListener('input', updateFormProgress);
    form.addEventListener('change', updateFormProgress);

    Object.keys(validators).forEach((fieldName) => {
      const ctrl = form.elements.namedItem(fieldName);
      if (!ctrl || !ctrl.addEventListener) return;
      ctrl.addEventListener('blur', () => {
        if ((ctrl.value || '').trim().length > 0 || ctrl.closest?.('.field')?.dataset.invalid === 'true') {
          setFieldState(fieldName, validators[fieldName](ctrl.value || ''));
        }
      });
      ctrl.addEventListener('input', () => {
        const wrapper = ctrl.closest?.('.field');
        if (wrapper?.dataset.invalid === 'true' || wrapper?.dataset.valid === 'true') {
          setFieldState(fieldName, validators[fieldName](ctrl.value || ''));
        }
      });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (errorBanner) errorBanner.hidden = true;

      const rawNotes = form.elements.message.value.trim();
      const metaParts = [];
      const loc = form.elements.location?.value?.trim();
      const curSys = form.elements.currentSystem?.value?.trim();
      const prioPkg = form.elements.priorityPackage?.value?.trim();
      const prefContact = form.elements.preferredContact?.value?.trim();

      if (loc) metaParts.push(`Location: ${loc}`);
      if (curSys) metaParts.push(`Current system: ${curSys}`);
      if (prioPkg) metaParts.push(`Desired package: ${prioPkg}`);
      if (prefContact) metaParts.push(`Preferred contact: ${prefContact}`);

      const combinedMessage = [metaParts.join(' | '), rawNotes].filter(Boolean).join('\n\n').slice(0, 2000);

      const rawCheck = {
        name: form.elements.name.value.trim(),
        organization: form.elements.organization.value.trim(),
        organizationType: form.elements.organizationType.value,
        organizationSize: form.elements.organizationSize.value,
        email: form.elements.email.value.trim(),
        phone: form.elements.phone.value.trim(),
        preferredDate: form.elements.preferredDate.value,
        message: rawNotes,
      };

      let firstInvalid = null;
      Object.keys(validators).forEach((key) => {
        const msg = validators[key](rawCheck[key] || '');
        setFieldState(key, msg, { shake: Boolean(msg) });
        if (msg && !firstInvalid) firstInvalid = form.elements.namedItem(key);
      });

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      const payload = {
        ...rawCheck,
        message: combinedMessage,
        website: form.elements.website.value,
        startedAt: Number(form.elements.startedAt.value || Date.now()),
      };

      if (submitBtn) submitBtn.disabled = true;
      if (submitLabel) {
        submitLabel.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span> Sending request...';
      }

      try {
        const res = await fetch('/api/book-demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.ok) {
          if (data.errors && typeof data.errors === 'object') {
            let firstServerErr = null;
            Object.entries(data.errors).forEach(([k, v]) => {
              setFieldState(k, String(v), { shake: true });
              if (!firstServerErr) firstServerErr = form.elements.namedItem(k);
            });
            firstServerErr?.focus?.();
          }
          if (errorBanner) {
            errorBanner.textContent =
              data.message || 'We could not send your request right now. Please check your details and try again.';
            errorBanner.hidden = false;
          }
          return;
        }

        trackEvent('demo_booking_submitted', {
          organizationType: payload.organizationType,
          organizationSize: payload.organizationSize,
        });

        const confirmName = document.getElementById('confirm-name');
        const confirmOrg = document.getElementById('confirm-org');
        const confirmRef = document.getElementById('confirm-ref');
        if (confirmName) confirmName.textContent = payload.name;
        if (confirmOrg) confirmOrg.textContent = payload.organization;
        if (confirmRef) confirmRef.textContent = data.reference || 'BOAT-RECEIVED';
        if (copyRefBtn) copyRefBtn.dataset.copied = 'false';
        if (copyChipLabel) copyChipLabel.textContent = 'Copy';

        form.hidden = true;
        if (successPanel) successPanel.hidden = false;
      } catch {
        if (errorBanner) {
          errorBanner.textContent = 'Connection error. Please check your internet and try again.';
          errorBanner.hidden = false;
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (submitLabel) submitLabel.textContent = 'Book my free BOAT demo';
      }
    });
  }

  if (copyRefBtn) {
    copyRefBtn.addEventListener('click', async () => {
      const code = document.getElementById('confirm-ref')?.textContent?.trim() || '';
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch {}
        ta.remove();
      }
      copyRefBtn.dataset.copied = 'true';
      if (copyChipLabel) copyChipLabel.textContent = 'Copied';
      setTimeout(() => {
        copyRefBtn.dataset.copied = 'false';
        if (copyChipLabel) copyChipLabel.textContent = 'Copy';
      }, 2000);
    });
  }

  if (bookAnotherBtn && form && successPanel) {
    bookAnotherBtn.addEventListener('click', () => {
      form.reset();
      if (dateInput) dateInput.value = eatDateISO(1);
      if (startedInput) startedInput.value = String(Date.now());
      Object.keys(validators).forEach((k) => setFieldState(k, ''));
      if (errorBanner) errorBanner.hidden = true;
      updateFormProgress();
      successPanel.hidden = true;
      form.hidden = false;
      document.getElementById('f-name')?.focus();
    });
  }
})();
