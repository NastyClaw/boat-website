(() => {
  'use strict';

  const prefersReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const escHtml = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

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
     2. Sticky Header, Reading Progress Bar & Mobile Drawer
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
  let drawerTimer = null;

  function setDrawerOpen(open) {
    if (!menuBtn || !drawer) return;
    clearTimeout(drawerTimer);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (menuIconPath) {
      menuIconPath.setAttribute('d', open ? 'M5 5L15 15M15 5L5 15' : 'M3 6H17M3 10H17M3 14H17');
    }
    if (open) {
      drawer.hidden = false;
      requestAnimationFrame(() => {
        drawer.dataset.open = 'true';
      });
    } else {
      drawer.dataset.open = 'false';
      drawerTimer = setTimeout(() => {
        drawer.hidden = true;
      }, 220);
    }
  }

  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      setDrawerOpen(menuBtn.getAttribute('aria-expanded') !== 'true');
    });
    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setDrawerOpen(false));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
        setDrawerOpen(false);
        menuBtn.focus();
      }
    });
    document.addEventListener('click', (e) => {
      if (
        menuBtn.getAttribute('aria-expanded') === 'true' &&
        !drawer.contains(e.target) &&
        !menuBtn.contains(e.target)
      ) {
        setDrawerOpen(false);
      }
    });
  }

  /* =========================================================
     3. Hero Auto-Sizing Kinetic Word Pill (Apple-Smooth Motion)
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

    const syncCurrentWidth = ({ instant = false } = {}) => {
      const currentText = HERO_WORDS[wordIdx] || 'operations';
      if (instant) {
        const prevTransition = wordPill.style.transition;
        wordPill.style.transition = 'none';
        wordPill.style.width = `${measurePillWidth(currentText)}px`;
        void wordPill.offsetWidth;
        wordPill.style.transition = prevTransition;
      } else {
        wordPill.style.width = `${measurePillWidth(currentText)}px`;
      }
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
      wordPill.style.width = `${nextWidth}px`;

      if (currentEl) {
        currentEl.classList.remove('is-current', 'is-entering');
        currentEl.classList.add('is-leaving');
        setTimeout(() => currentEl.remove(), prefersReducedMotion() ? 220 : 340);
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
      } else if (heroInView) {
        syncCurrentWidth({ instant: true });
        scheduleNext();
      }
    });

    scheduleNext();
  }

  /* =========================================================
     4. Interactive Role Switcher & Approval Preview (#platform)
     ========================================================= */
  const ROLES = {
    teller: {
      title: 'Teller & loan officer view',
      desc: 'Opens till sessions, receives savings, pays withdrawals, and prepares loan applications without access to change posted management accounts.',
    },
    bursar: {
      title: 'School bursar & teacher view',
      desc: 'Manages classes, fee invoices, bursaries, parent receipts, petty cash, and Vote Book budgets while keeping school accounts organized.',
    },
    cashier: {
      title: 'Cashier & front-desk view',
      desc: 'Rings quick counter sales, scans barcodes, checks in hotel guests, or bills clinic visits using a quick Staff PIN.',
    },
    production: {
      title: 'Production & storekeeper view',
      desc: 'Handles store requisitions, stock counts, bills of materials, work orders, job cards, and quality checks on the shop floor.',
    },
    accountant: {
      title: 'Accountant, manager & director view',
      desc: 'Reviews approvals, reconciles cash and bank accounts, runs budgets and trial balances, and reads clear financial statements.',
    },
  };

  const roleBtns = document.querySelectorAll('.role-btn');
  const roleTitle = document.getElementById('role-title');
  const roleDesc = document.getElementById('role-desc');

  roleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const info = ROLES[btn.dataset.role];
      if (!info) return;
      roleBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (roleTitle) roleTitle.textContent = info.title;
      if (roleDesc) roleDesc.textContent = info.desc;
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
        poSub.textContent = 'Manager sign-off recorded in the activity log and posted to supplier accounts.';
      } else {
        approveBtn.textContent = 'Test manager sign-off';
        poSub.textContent = 'Prepared by store staff. Waiting for manager approval before payment.';
      }
    });
  }

  /* =========================================================
     5. Interactive 9-Industry Selector (#solutions) — 100% Brief Verified
     ========================================================= */
  const INDUSTRIES = {
    sacco: {
      winTitle: 'SACCO daily workflow',
      badge: 'Sample flow',
      headline: 'Manage members, savings, lending, teller operations, and financial oversight in one SACCO workspace.',
      desc: 'Keep member profiles, savings products, fixed deposits, loan approvals, repayments, and daily teller cashbooks in one clear system with role-controlled permissions.',
      chips: ['Members', 'Savings & fixed deposits', 'Teller sessions & cashbook', 'Loans, approvals & collections', 'Provisioning & reports', 'Member self-service'],
      rows: [
        ['1. Teller records member deposit', 'Till session updated and member receipt issued', 'Savings updated'],
        ['2. Loan assessed and approved', 'Disbursement, schedule, and collections tracked', 'Role-checked'],
        ['3. Cashbook and portfolio report', 'Arrears, provisioning, and accounts stay in sync', 'Management view'],
      ],
      orgType: 'SACCO',
      orgSize: '501–2,500 members',
      pkg: 'SACCO or MFI core',
      btnText: 'Request a SACCO demo',
      guideText: 'Open full SACCO page',
      guideHref: '/solutions#sacco',
    },
    mfi: {
      winTitle: 'Microfinance credit workflow',
      badge: 'Credit lifecycle',
      headline: 'Run the credit lifecycle from application to collections while keeping portfolio risk visible.',
      desc: 'Track borrowers, loan products, assessments, approvals, disbursements, collections, restructures, write-offs, and provisioning in one workspace.',
      chips: ['Borrowers & products', 'Applications & approvals', 'Disbursement & servicing', 'Collections & risk', 'Restructures & write-offs', 'Provisioning & reports'],
      rows: [
        ['1. Borrower loan application', 'Product rules and repayment schedule prepared', 'Assessed'],
        ['2. Approval and disbursement', 'Role-checked release posted to accounts', 'Disbursed'],
        ['3. Collections and portfolio risk', 'Arrears, restructures, and provisioning visible', 'Tracked'],
      ],
      orgType: 'Microfinance (MFI)',
      orgSize: 'Up to 500 members',
      pkg: 'SACCO or MFI core',
      btnText: 'Request a microfinance demo',
      guideText: 'Open microfinance page',
      guideHref: '/solutions#microfinance',
    },
    school: {
      winTitle: 'School fee & Vote Book workflow',
      badge: 'School finance',
      headline: 'Bring school operations and fee management into a connected finance workspace.',
      desc: 'Organize students and parents by class, set fee structures, apply bursaries, issue invoices and receipts, follow up on unpaid balances, and manage Vote Book budgets.',
      chips: ['Students, parents & classes', 'Fee structures & bursaries', 'Invoices, payments & receipts', 'Credit control & collections', 'Rentals & petty cash', 'Vote book'],
      rows: [
        ['1. Term fees billed by class', 'Bursaries applied to eligible student accounts', 'Invoiced'],
        ['2. Fee payment received', 'Numbered receipt issued and balance updated', 'Receipted'],
        ['3. Petty cash & Vote Book', 'Spending and collections visible to school heads', 'Balanced'],
      ],
      orgType: 'School',
      orgSize: '301–800 students',
      pkg: 'School finance',
      btnText: 'Request a school demo',
      guideText: 'Open full school page',
      guideHref: '/solutions#school',
    },
    hotel: {
      winTitle: 'Hotel & lodge daily workflow',
      badge: 'Hospitality',
      headline: 'Connect guest service, food and beverage operations, billing, stock, and financial control.',
      desc: 'Link front desk stays, hotel POS, kitchen operations, room service, guest payments, store inventory, and supplier purchases straight into your accounts.',
      chips: ['Front desk & guests', 'Hotel POS & room service', 'Kitchen operations', 'Billing & payments', 'Inventory & purchases', 'Accounting'],
      rows: [
        ['1. Guest check-in & room service', 'Restaurant and kitchen orders added to guest bill', 'Folio active'],
        ['2. Kitchen & bar stock used', 'Store inventory balances updated as orders move', 'Stock tracked'],
        ['3. Guest payment & daily close', 'Receipts, purchases, and accounts reconciled', 'Management view'],
      ],
      orgType: 'Hotel & lodge',
      orgSize: '11–50 people',
      pkg: 'Hospitality operations',
      btnText: 'Request a hospitality demo',
      guideText: 'Open hospitality page',
      guideHref: '/solutions#hotel',
    },
    retail: {
      winTitle: 'Retail & wholesale workflow',
      badge: 'POS & stock',
      headline: 'Sell faster, control stock, manage credit, and see daily performance in one retail system.',
      desc: 'Scan barcodes at the counter, manage credit customers and payments, track stock movements and purchases, and read daily sales and accounting reports.',
      chips: ['Retail POS & barcodes', 'Customers & credit invoices', 'Payments', 'Inventory & purchases', 'Credit-sales reporting', 'Accounting'],
      rows: [
        ['1. Counter sale or credit invoice', 'Barcodes scanned and receipt or invoice issued', 'Sale recorded'],
        ['2. Stock & customer debt updated', 'Shelf balance reduced and credit aging tracked', 'Stock synced'],
        ['3. Daily sales & cash summary', 'Payments, purchases, and ledger stay aligned', 'Management view'],
      ],
      orgType: 'Retail & wholesale',
      orgSize: '1–10 people',
      pkg: 'Sales and service',
      btnText: 'Request a retail demo',
      guideText: 'Open full retail page',
      guideHref: '/solutions#retail',
    },
    manufacturing: {
      winTitle: 'Production & costing workflow',
      badge: 'Traceability',
      headline: 'Plan production, control materials, track work in progress, and understand product costs.',
      desc: 'Follow raw materials from store inventory through bills of materials, work orders, job cards, and quality checks right into finished unit costs and financial statements.',
      chips: ['Bills of materials', 'Work orders & job cards', 'Operations & quality', 'Production entries', 'Costing, WIP & price lists', 'Inventory & accounting'],
      rows: [
        ['1. Work order & materials issued', 'Bills of materials and job cards guide the batch', 'WIP started'],
        ['2. Production & quality check', 'Output recorded and finished stock updated', 'Verified'],
        ['3. Unit cost & financial report', 'Material and production costs flow into accounts', 'Costed'],
      ],
      orgType: 'Manufacturing',
      orgSize: '51–200 people',
      pkg: 'Production operations',
      btnText: 'Request a manufacturing demo',
      guideText: 'Open manufacturing page',
      guideHref: '/solutions#manufacturing',
    },
    clinic: {
      winTitle: 'Clinic & pharmacy workflow',
      badge: 'Patient & stock',
      headline: 'Connect patient service, clinical activity, billing, stock, and financial reporting.',
      desc: 'Link patient registration, consultations, laboratory workflows, clinic and pharmacy POS, medicine stock, and supplier purchases to clean financial reports.',
      chips: ['Clinic POS', 'Patients & consultations', 'Laboratory workflows', 'Inventory & purchases', 'Billing & accounting'],
      rows: [
        ['1. Patient visit & lab request', 'Consultation and lab activity recorded cleanly', 'Visit logged'],
        ['2. Pharmacy POS & billing', 'Medicine stock updated and patient bill settled', 'Stock deducted'],
        ['3. Purchasing & clinic accounts', 'Supplier bills and daily revenue posted to ledger', 'Management view'],
      ],
      orgType: 'Clinic & pharmacy',
      orgSize: '11–50 people',
      pkg: 'Sales and service',
      btnText: 'Request a clinic demo',
      guideText: 'Open clinic page',
      guideHref: '/solutions#clinic',
    },
    vsla: {
      winTitle: 'VSLA group savings workflow',
      badge: 'Group records',
      headline: 'Support group savings and lending with clearer records, member visibility, and communications.',
      desc: 'Keep group savings, wallet activity, selected lending controls, member updates, and clear summary reports organized in one place.',
      chips: ['VSLA operations', 'Wallet', 'Savings & lending controls', 'Communications & mobile channel', 'Reporting'],
      rows: [
        ['1. Group meeting contributions', 'Member savings and wallet balances recorded', 'Saved'],
        ['2. Selected lending controls', 'Group loans and repayments tracked clearly', 'Recorded'],
        ['3. Member updates & reports', 'Summaries shared on enabled group channels', 'Visible'],
      ],
      orgType: 'VSLA group',
      orgSize: 'Up to 500 members',
      pkg: 'SACCO or MFI core',
      btnText: 'Request a VSLA demo',
      guideText: 'Open VSLA page',
      guideHref: '/solutions#vsla',
    },
    practice: {
      winTitle: 'Accounting practice workspace',
      badge: 'Client delivery',
      headline: 'Give an accounting practice a structured workspace for client delivery, quality, and profitability.',
      desc: 'Manage client workspaces, engagements, documents, document requests, tasks, reconciliations, annual accounts, staff time, expenses, and client billing.',
      chips: ['Client workspace & portal', 'Engagements & tasks', 'Documents & requests', 'Reconciliation & annual accounts', 'Time, expenses & billing'],
      rows: [
        ['1. Client engagement & requests', 'Tasks and missing documents tracked in portal', 'Organized'],
        ['2. Reconciliation & accounts', 'Books reviewed and annual accounts prepared', 'Reviewed'],
        ['3. Time, expenses & billing', 'Practice effort connected to client invoicing', 'Billed'],
      ],
      orgType: 'Accounting practice',
      orgSize: '11–50 people',
      pkg: 'Client & multi-organization',
      btnText: 'Request a practice demo',
      guideText: 'Open practice page',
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
    // Endowed progress baseline starts at 25% and reaches 100% smoothly
    const pct = Math.min(100, Math.round(25 + (filled / watched.length) * 75));
    progressFill.style.width = `${pct}%`;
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

  function activateIndustry(key, { scroll = false, userInitiated = false } = {}) {
    const item = INDUSTRIES[key];
    if (!item || !indStage) return;

    indTabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.ind === key)));
    quickChips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.jumpIndustry === key)));

    const render = () => {
      const winTitle = document.getElementById('ind-win-title');
      const winBadge = document.getElementById('ind-win-badge');
      const rowsEl = document.getElementById('ind-rows');
      const headEl = document.getElementById('ind-headline');
      const descEl = document.getElementById('ind-desc');
      const chipsEl = document.getElementById('ind-chips');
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
      if (chipsEl) {
        chipsEl.innerHTML = item.chips.map((c) => `<span class="ind-mod-chip">${escHtml(c)}</span>`).join('');
      }
      if (demoBtn) {
        demoBtn.textContent = item.btnText;
        demoBtn.dataset.orgType = item.orgType;
        demoBtn.dataset.orgSize = item.orgSize;
        demoBtn.dataset.package = item.pkg;
      }
      if (guideLink) {
        guideLink.textContent = item.guideText;
        guideLink.href = item.guideHref;
      }
    };

    if (prefersReducedMotion()) {
      render();
    } else {
      indStage.dataset.swapping = 'true';
      setTimeout(() => {
        render();
        requestAnimationFrame(() => {
          indStage.dataset.swapping = 'false';
        });
      }, 110);
    }

    if (userInitiated) {
      try { sessionStorage.setItem('boat_selected_industry', key); } catch {}
      applyPrefill({ orgType: item.orgType, orgSize: item.orgSize, pkg: item.pkg });
      trackEvent('industry_select', { industry: key });
    }

    if (scroll) {
      document.getElementById('solutions')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }

  indTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      if (tab.getAttribute('aria-selected') !== 'true') {
        activateIndustry(tab.dataset.ind, { userInitiated: true });
      }
    });
  });

  quickChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      activateIndustry(chip.dataset.jumpIndustry, { scroll: true, userInitiated: true });
    });
  });

  // Restore remembered industry if visitor navigated across subpages
  try {
    const savedInd = sessionStorage.getItem('boat_selected_industry');
    if (savedInd && INDUSTRIES[savedInd]) {
      activateIndustry(savedInd, { scroll: false, userInitiated: false });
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
      if (el.getAttribute('href') === '#book') {
        setTimeout(() => {
          document.getElementById('f-name')?.focus({ preventScroll: true });
        }, 350);
      }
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
     7. Searchable Modules Directory (/modules)
     ========================================================= */
  const modSearch = document.getElementById('mod-search');
  const modFilterBtns = document.querySelectorAll('[data-mod-cat]');
  const modCards = Array.from(document.querySelectorAll('#mod-dir-grid .mod-card'));
  const modEmpty = document.getElementById('mod-dir-empty');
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

  /* =========================================================
     8. Smooth Interruptible FAQ Accordion
     ========================================================= */
  document.querySelectorAll('details.faq-item').forEach((details) => {
    const summary = details.querySelector('summary');
    const body = details.querySelector('.faq-body');
    if (!summary || !body) return;
    let anim = null;

    summary.addEventListener('click', (e) => {
      if (prefersReducedMotion() || !body.animate) return;
      e.preventDefault();
      if (anim) anim.cancel();

      if (!details.open) {
        details.open = true;
        const endH = body.offsetHeight;
        anim = body.animate(
          [{ height: '0px', opacity: 0 }, { height: `${endH}px`, opacity: 1 }],
          { duration: 210, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        anim.onfinish = () => { anim = null; };
      } else {
        const startH = body.offsetHeight;
        anim = body.animate(
          [{ height: `${startH}px`, opacity: 1 }, { height: '0px', opacity: 0 }],
          { duration: 170, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        anim.onfinish = () => {
          details.open = false;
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
        if (submitLabel) submitLabel.textContent = 'Request a BOAT demo';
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
