/* course.js — module registry and page chrome for the Rail Vehicle Dynamics course */
(function () {
  'use strict';
  const MODS = [
    { id: '01', file: 'm01-vibration-fundamentals.html', title: 'Mechanical Vibration Fundamentals', sub: 'Single and two degree-of-freedom systems, resonance, transmissibility and modal analysis applied to rail vehicle suspensions.', dur: '60 min', pre: 'None', std: 'ISO 2041' , lvl: 'Foundation' },
    { id: '02', file: 'm02-longitudinal-dynamics.html', title: 'Longitudinal Train Dynamics', sub: 'Running resistance, tractive effort characteristics, braking, gradient and curve effects. Run-time and energy calculation over a route profile.', dur: '75 min', pre: 'Module 01 (recommended)', std: 'EN 14067, UIC 544-1', lvl: 'Foundation' },
    { id: '03', file: 'm03-wheel-rail-adhesion.html', title: 'Wheel-Rail Adhesion, Creep and Wheel-Slip Control', sub: 'Tangential contact mechanics, the creep-force law, adhesion limits and the dynamics of wheel-slide protection.', dur: '75 min', pre: 'Module 02', std: 'EN 15595, UIC 541-05', lvl: 'Intermediate' },
    { id: '04', file: 'm04-wheelset-kinematics.html', title: 'Wheelset Kinematics and Profile Geometry', sub: 'Conicity, rolling radius difference, Klingel’s formula and the geometry of kinematic oscillation and curve negotiation.', dur: '60 min', pre: 'None', std: 'EN 15302, EN 13715', lvl: 'Foundation' },
    { id: '05', file: 'm05-wheelset-hunting.html', title: 'Wheelset Stability and Hunting', sub: 'Linear stability of a restrained wheelset with creep, root locus against speed, and non-linear limit cycles with flange contact.', dur: '90 min', pre: 'Modules 03, 04', std: 'EN 14363, UIC 518', lvl: 'Intermediate' },
    { id: '06', file: 'm06-vehicle-lateral-stability.html', title: 'Vehicle Lateral Dynamics and Bogie Stability', sub: 'Fourteen-degree-of-freedom lateral model, eigenvalue analysis, mode shapes and the influence of primary stiffness and yaw dampers.', dur: '90 min', pre: 'Module 05', std: 'EN 14363, UIC 518', lvl: 'Advanced' },
    { id: '07', file: 'm07-curving-and-cant.html', title: 'Curve Negotiation, Cant and Lateral Acceleration', sub: 'Cant, cant deficiency, transition design, quasi-static curving forces, derailment criteria and carbody roll including crosswind.', dur: '75 min', pre: 'Modules 02, 04', std: 'IRPWM, EN 13803, EN 14363', lvl: 'Intermediate' },
    { id: '08', file: 'm08-vertical-ride.html', title: 'Vertical Ride Dynamics and Passenger Comfort', sub: 'Three-mass vehicle model on random track spectra, frequency weighting, ride indices and a skyhook damper comparison.', dur: '90 min', pre: 'Module 01', std: 'ISO 2631-1, EN 12299', lvl: 'Intermediate' },
    { id: '09', file: 'm09-wheel-rail-impact.html', title: 'Wheel-Rail Impact Loading and Track Response', sub: 'Non-linear Hertzian contact, wheel-flat impact on a three-layer track, dynamic amplification and beam-on-elastic-foundation response.', dur: '60 min', pre: 'Module 01', std: 'EN 15313, UIC 510-2', lvl: 'Intermediate' },
    { id: '10', file: 'm10-in-train-forces.html', title: 'In-Train Forces and Coupler Dynamics', sub: 'Multi-body longitudinal model with coupler slack and draft gear; start-up, braking and slack-action transients, brake delay and distributed power.', dur: '75 min', pre: 'Module 02', std: 'EN 15551, EN 15566 (reference)', lvl: 'Advanced' }
  ];
  const BASE = (function () { const s = document.currentScript; return s ? s.src.replace(/assets\/course\.js.*$/, '') : ''; })();

  function mount() {
    const id = document.body.getAttribute('data-mod');
    const idx = MODS.findIndex(m => m.id === id), m = MODS[idx];
    const main = document.querySelector('main.content');
    const isIndex = !m;
    const nav = (cur) => '<a href="' + BASE + 'index.html" class="' + (cur === 'idx' ? 'cur' : '') + '">Course Index</a>' +
      '<a href="' + BASE + '../index.html">Analysis Platform</a><a href="' + BASE + '../documentation.html">Documentation</a><a href="' + BASE + '../coach.html">Coach 3D</a>';
    const top = document.createElement('div'); top.className = 'topbar';
    top.innerHTML = '<div class="topbar-in"><div class="brandwrap"><img class="brandlogo" src="' + BASE + '../images/indian-railways-logo.png" alt="Indian Railways"><div class="brand"><b>Rail Vehicle Dynamics</b><span>RS-HSRA Learning Modules &middot; Kinetics and Dynamics of Rail Vehicles</span></div></div><nav class="topnav">' + nav(isIndex ? 'idx' : '') + '</nav></div>';
    document.body.insertBefore(top, document.body.firstChild);
    if (isIndex) { addFooter(); return; }

    const hdr = document.createElement('div'); hdr.className = 'mod-hdr';
    hdr.innerHTML = '<div class="mod-hdr-in"><div class="crumb"><a href="' + BASE + 'index.html">Course Index</a> / Module ' + m.id + '</div><h1>Module ' + m.id + '. ' + m.title + '</h1><p class="lede">' + m.sub + '</p>' +
      '<dl class="meta"><div><dt>Level</dt><dd>' + m.lvl + '</dd></div><div><dt>Study time</dt><dd>' + m.dur + '</dd></div><div><dt>Prerequisites</dt><dd>' + m.pre + '</dd></div><div><dt>Related standards</dt><dd>' + m.std + '</dd></div></dl></div>';
    top.after(hdr);

    const page = document.createElement('div'); page.className = 'page';
    const toc = document.createElement('aside'); toc.className = 'toc'; toc.innerHTML = '<h4>Contents</h4>';
    main.parentNode.insertBefore(page, main); page.appendChild(toc); page.appendChild(main);
    main.querySelectorAll('section[id]').forEach(sec => {
      const h = sec.querySelector('h2'); if (!h) return;
      const a = document.createElement('a'); a.href = '#' + sec.id; a.textContent = h.textContent; toc.appendChild(a);
    });
    const pg = document.createElement('div'); pg.className = 'pager';
    const prev = MODS[idx - 1], next = MODS[idx + 1];
    pg.innerHTML = (prev ? '<a href="' + BASE + prev.file + '">&larr; Module ' + prev.id + ': ' + prev.title + '</a>' : '<span></span>') + (next ? '<a href="' + BASE + next.file + '">Module ' + next.id + ': ' + next.title + ' &rarr;</a>' : '<span></span>');
    page.after(pg);
    addFooter();
  }
  function addFooter() {
    const f = document.createElement('div'); f.className = 'footer';
    f.textContent = 'High Speed Rolling Stock Analysis Platform — Learning Modules. Simulations are simplified engineering models for instruction and are not a substitute for certified multi-body simulation or type testing.';
    document.body.appendChild(f);
  }
  window.COURSE = { modules: MODS, mount };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
