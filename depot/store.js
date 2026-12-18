/* Data layer. Uses Supabase when depot/config.js has a URL + key; otherwise DEMO mode (localStorage, synthetic data). */
(function (g) {
  'use strict';
  const C = g.DEPOT_CONFIG || {};
  const LIVE = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY && g.supabase);
  const sb = LIVE ? g.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;
  const DAY = 86400000;

  /* ---------------- demo data (clearly synthetic) ---------------- */
  const DEMO_KEY = 'depot_demo_v3';
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const PARAMS = [
    ['wheel_dia','Wheel diameter','mm','Wheels & bogie',['DTC','MC','TC','NDTC'],915,890,null,870,null,1,10],
    ['flange_th','Wheel flange thickness','mm','Wheels & bogie',['DTC','MC','TC','NDTC'],28.5,25,null,23,null,1,11],
    ['brake_pad','Brake pad thickness','mm','Brakes',['DTC','MC','TC','NDTC'],30,12,null,8,null,1,20],
    ['brake_pipe','Brake pipe pressure','bar','Brakes',['DTC','MC','TC','NDTC'],5.0,4.8,5.2,4.6,5.4,2,21],
    ['axlebox_temp','Axle-box bearing temperature','°C','Wheels & bogie',['DTC','MC','TC','NDTC'],45,null,70,null,85,1,12],
    ['bogie_lat','Bogie lateral acceleration (peak)','m/s²','Wheels & bogie',['DTC','MC','TC','NDTC'],1.5,null,4,null,6,2,13],
    ['tm_temp','Traction motor winding temperature','°C','Traction',['MC'],90,null,150,null,180,1,30],
    ['tm_ir','Traction motor insulation resistance','MΩ','Traction',['MC'],100,20,null,5,null,1,31],
    ['gear_oil_temp','Gearbox oil temperature','°C','Traction',['MC'],60,null,100,null,120,1,32],
    ['panto_carbon','Pantograph carbon strip thickness','mm','Pantograph',['TC'],20,8,null,5,null,1,40],
    ['panto_force','Pantograph static contact force','N','Pantograph',['TC'],70,60,80,50,90,1,41],
    ['battery_v','Battery voltage','V','Electrical',['DTC','MC','TC','NDTC'],110,102,null,96,null,1,50],
    ['hvac_dt','HVAC supply-to-return ΔT','°C','HVAC',['DTC','MC','TC','NDTC'],10,6,null,4,null,1,60]
  ].map((a, i) => ({ id: i + 1, code: a[0], name: a[1], unit: a[2], category: a[3], applies: a[4], baseline: a[5], warn_min: a[6], warn_max: a[7], crit_min: a[8], crit_max: a[9], decimals: a[10], sort: a[11] }));

  function seedDemo() {
    const r = rng(20260101), now = Date.now();
    const types = ['DTC','NDTC','TC','MC','MC','NDTC','TC','DTC'];
    const coaches = types.map((t, i) => ({ id: i + 1, coach_no: 'DEMO-' + String(i + 1).padStart(2, '0') + '-' + t, ctype: t, rake: 'DEMO RAKE 1', position: i + 1, active: true }));
    // per-parameter drift per day while in service (sign = direction of degradation), and whether maintenance restores it
    const beh = { wheel_dia: [-0.045, 0], flange_th: [-0.018, 1], brake_pad: [-0.06, 1], brake_pipe: [0, 1], axlebox_temp: [0.04, 1], bogie_lat: [0.012, 1], tm_temp: [0.09, 1], tm_ir: [-0.25, 1], gear_oil_temp: [0.05, 1], panto_carbon: [-0.05, 1], panto_force: [-0.02, 1], battery_v: [-0.012, 1], hvac_dt: [-0.012, 1] };
    const noise = { wheel_dia: .15, flange_th: .08, brake_pad: .3, brake_pipe: .05, axlebox_temp: 1.5, bogie_lat: .15, tm_temp: 3, tm_ir: 3, gear_oil_temp: 2, panto_carbon: .2, panto_force: 1.5, battery_v: .4, hvac_dt: .3 };
    const jobs = [], meas = []; let jid = 1, mid = 1;
    coaches.forEach((c, ci) => {
      const wear = 0.7 + r() * 0.9 + (ci === 3 ? 0.9 : 0) + (ci === 6 ? 0.7 : 0);   // coaches 4 and 7 degrade faster
      const state = {}; PARAMS.forEach(p => { state[p.code] = p.baseline; });
      let t = now - 215 * DAY;
      for (let k = 0; k < 7; k++) {
        const gap = 24 + r() * 5;
        t += gap * DAY;
        const job = { id: jid++, coach_id: c.id, job_type: k % 6 === 5 ? 'D3' : 'D2', work_order: 'DEMO/WO/' + (1000 + jid), odometer_km: Math.round(20000 + k * 9000 + r() * 1500), ambient_c: Math.round(18 + r() * 18), notes: 'Synthetic demo record', created_by: 'demo', created_at: new Date(t).toISOString() };
        jobs.push(job);
        PARAMS.filter(p => p.applies.includes(c.ctype)).forEach(p => {
          const [d, restores] = beh[p.code];
          state[p.code] += d * wear * gap + (r() - .5) * 2 * noise[p.code];
          const before = state[p.code];
          let after = before;
          if (restores) after = p.baseline + (r() - .5) * noise[p.code] * 1.5 + (before - p.baseline) * 0.08;
          if (p.code === 'wheel_dia') after = before - 1.2;
          state[p.code] = after;
          const dec = p.decimals;
          [['before', before, 0], ['after', after, 3 * 3600e3]].forEach(([ph, v, off]) =>
            meas.push({ id: mid++, job_id: job.id, coach_id: c.id, parameter_id: p.id, phase: ph, value: +v.toFixed(dec), source: 'manual', remarks: '', recorded_by: 'demo', recorded_at: new Date(t + off).toISOString() }));
        });
      }
    });
    const rakes = [
      { id: 1, rake_no: 'DEMO RAKE A', train_nos: '00001/00002', service: 'Demo Express (synthetic)', from_station: 'Demo City A', to_station: 'Demo City B', via: 'Demo Junction', formation: 8, built: 'Demo', inducted_on: '2025-07-11', notes: 'Synthetic demo rake', active: true },
      { id: 2, rake_no: 'DEMO RAKE B', train_nos: '00003/00004', service: 'Demo Intercity (synthetic)', from_station: 'Demo City A', to_station: 'Demo City C', via: null, formation: 8, built: 'Demo', inducted_on: '2025-09-01', notes: '', active: true }];
    coaches.forEach((c, i) => { c.rake_id = i < 4 ? 1 : 2; });
    const cat = ['Air conditioning', 'Door / gangway', 'Toilet / water', 'Lighting / electrical', 'Ride / bogie', 'Interior / seats'];
    const complaints = [[1, 2, 0, 'high', 'open', 'AC not cooling in rear half of coach', 3], [1, 4, 1, 'medium', 'in_progress', 'Automatic door slow to close', 8], [2, 6, 2, 'low', 'closed', 'Tap in toilet leaking', 20], [2, 7, 5, 'medium', 'open', 'Two seat recliners jammed', 2], [1, 1, 3, 'low', 'closed', 'Reading light flickering', 33], [1, 3, 4, 'high', 'open', 'Vibration felt near doors at speed', 1]]
      .map((x, i) => ({ id: i + 1, rake_id: x[0], coach_id: x[1], category: cat[x[2]], severity: x[3], status: x[4], description: x[5], reported_by: 'demo', reported_at: new Date(now - x[6] * DAY).toISOString(), closed_at: x[4] === 'closed' ? new Date(now - (x[6] - 2) * DAY).toISOString() : null, resolution: x[4] === 'closed' ? 'Rectified and tested' : null }));
    return { coaches, parameters: PARAMS, jobs, measurements: meas, rakes, complaints, nid: { coach: 100, param: 100, job: jid, meas: mid, rake: 100, comp: 100 }, users: [
      { id: 'demo-staff', full_name: 'Demo Technician', employee_id: 'T-101', role: 'staff', approved: true },
      { id: 'demo-officer', full_name: 'Demo Depot Officer', employee_id: 'O-201', role: 'officer', approved: true },
      { id: 'demo-admin', full_name: 'Demo Admin', employee_id: 'A-001', role: 'admin', approved: true },
      { id: 'demo-new', full_name: 'New Joiner (pending)', employee_id: 'T-150', role: 'staff', approved: false } ] };
  }
  const demo = {
    load() { try { const d = JSON.parse(localStorage.getItem(DEMO_KEY)); if (d) return d; } catch (e) {} const d = seedDemo(); localStorage.setItem(DEMO_KEY, JSON.stringify(d)); return d; },
    save(d) { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); }
  };

  /* ---------------- public API ---------------- */
  const Store = {
    live: LIVE,
    /* ----- auth ----- */
    async session() {
      if (LIVE) { const { data } = await sb.auth.getSession(); return data.session ? { id: data.session.user.id, email: data.session.user.email } : null; }
      const r = sessionStorage.getItem('depot_demo_user'); return r ? { id: r, email: r + '@demo.local' } : null;
    },
    async signIn(email, pw) {
      if (!LIVE) throw new Error('Demo mode: use the demo role buttons.');
      const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error;
    },
    async signUp(email, pw, name, emp) {
      if (!LIVE) throw new Error('Demo mode: sign-up is disabled.');
      const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { full_name: name, employee_id: emp } } });
      if (error) throw error; return data;
    },
    async resetPassword(email) { if (!LIVE) throw new Error('Demo mode'); const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (error) throw error; },
    demoLogin(id) { sessionStorage.setItem('depot_demo_user', id); },
    async signOut() { if (LIVE) await sb.auth.signOut(); sessionStorage.removeItem('depot_demo_user'); },
    resetDemo() { localStorage.removeItem(DEMO_KEY); },
    async profile() {
      const s = await Store.session(); if (!s) return null;
      if (!LIVE) return Object.assign({ email: s.email }, demo.load().users.find(u => u.id === s.id));
      const { data, error } = await sb.from('profiles').select('*').eq('id', s.id).maybeSingle();
      if (error) throw error; return data ? Object.assign({ email: s.email }, data) : { id: s.id, email: s.email, role: 'staff', approved: false, full_name: '' };
    },
    /* ----- reads ----- */
    async all() {
      if (!LIVE) { const d = demo.load(); Store.v2 = true; return { coaches: d.coaches, parameters: d.parameters, jobs: d.jobs, measurements: d.measurements, rakes: d.rakes, complaints: d.complaints }; }
      const page = async (t, order) => { let out = [], from = 0; for (;;) { const { data, error } = await sb.from(t).select('*').order(order).range(from, from + 999); if (error) throw error; out = out.concat(data); if (data.length < 1000) break; from += 1000; } return out; };
      const [coaches, parameters, jobs, measurements] = await Promise.all([page('coaches', 'id'), page('parameters', 'sort'), page('jobs', 'id'), page('measurements', 'id')]);
      let rakes = [], complaints = []; Store.v2 = true;
      try { rakes = await page('rakes', 'id'); complaints = await page('complaints', 'id'); } catch (e) { Store.v2 = false; rakes = []; complaints = []; }   // schema_v2.sql not run yet
      return { coaches, parameters, jobs, measurements, rakes, complaints };
    },
    async users() {
      if (!LIVE) return demo.load().users;
      const { data, error } = await sb.from('profiles').select('*').order('created_at'); if (error) throw error; return data;
    },
    /* ----- writes ----- */
    async addJob(job, rows) {
      const me = await Store.session();
      if (!LIVE) {
        const d = demo.load(); job = Object.assign({}, job, { id: d.nid.job++, created_by: me.id, created_at: job.created_at || new Date().toISOString() }); d.jobs.push(job);
        rows.forEach(m => d.measurements.push(Object.assign({}, m, { id: d.nid.meas++, job_id: job.id, coach_id: job.coach_id, recorded_by: me.id, recorded_at: m.recorded_at || job.created_at })));
        demo.save(d); return job;
      }
      const { data, error } = await sb.from('jobs').insert(job).select().single(); if (error) throw error;
      if (rows.length) { const { error: e2 } = await sb.from('measurements').insert(rows.map(m => Object.assign({}, m, { job_id: data.id, coach_id: data.coach_id }))); if (e2) throw e2; }
      return data;
    },
    async addMeasurements(jobId, coachId, rows) {   // add the "after" values to an existing job
      const me = await Store.session();
      if (!LIVE) { const d = demo.load(); rows.forEach(m => d.measurements.push(Object.assign({}, m, { id: d.nid.meas++, job_id: jobId, coach_id: coachId, recorded_by: me.id, recorded_at: m.recorded_at || new Date().toISOString() }))); demo.save(d); return; }
      const { error } = await sb.from('measurements').insert(rows.map(m => Object.assign({}, m, { job_id: jobId, coach_id: coachId }))); if (error) throw error;
    },
    async saveCoach(c) {
      if (!LIVE) { const d = demo.load(); if (c.id) Object.assign(d.coaches.find(x => x.id === c.id), c); else d.coaches.push(Object.assign({ id: d.nid.coach++, active: true }, c)); demo.save(d); return; }
      const { error } = c.id ? await sb.from('coaches').update(c).eq('id', c.id) : await sb.from('coaches').insert(c); if (error) throw error;
    },
    async saveParam(p) {
      if (!LIVE) { const d = demo.load(); if (p.id) Object.assign(d.parameters.find(x => x.id === p.id), p); else d.parameters.push(Object.assign({ id: d.nid.param++ }, p)); demo.save(d); return; }
      const { error } = p.id ? await sb.from('parameters').update(p).eq('id', p.id) : await sb.from('parameters').insert(p); if (error) throw error;
    },
    async setUser(id, patch) {
      if (!LIVE) { const d = demo.load(); Object.assign(d.users.find(u => u.id === id), patch); demo.save(d); return; }
      const { error } = await sb.from('profiles').update(patch).eq('id', id); if (error) throw error;
    },
    /* ----- site settings: public read, admin write (schema_v3.sql) ----- */
    async getSetting(key) {
      if (!LIVE) { try { return { ok: true, value: JSON.parse(localStorage.getItem('depot_demo_settings') || '{}')[key] }; } catch (e) { return { ok: true, value: undefined }; } }
      const { data, error } = await sb.from('site_settings').select('value').eq('key', key).maybeSingle();
      return error ? { ok: false, value: undefined } : { ok: true, value: data ? data.value : undefined };
    },
    async setSetting(key, value) {
      if (!LIVE) { const s = JSON.parse(localStorage.getItem('depot_demo_settings') || '{}'); s[key] = value; localStorage.setItem('depot_demo_settings', JSON.stringify(s)); return; }
      const me = await Store.session();
      const { error } = await sb.from('site_settings').upsert({ key, value, updated_at: new Date().toISOString(), updated_by: me ? me.id : null }); if (error) throw error;
    },
    /* ----- rakes (admin) and complaints (staff, officer, admin) ----- */
    async saveRake(r) {
      if (!LIVE) { const d = demo.load(); if (r.id) Object.assign(d.rakes.find(x => x.id === r.id), r); else d.rakes.push(Object.assign({ id: d.nid.rake++, active: true }, r)); demo.save(d); return; }
      const { error } = r.id ? await sb.from('rakes').update(r).eq('id', r.id) : await sb.from('rakes').insert(r); if (error) throw error;
    },
    async deleteRake(id) {                       // coaches stay, they are just un-assigned; complaints stay without a rake
      if (!LIVE) { const d = demo.load(); d.rakes = d.rakes.filter(r => r.id !== id); d.coaches.forEach(c => { if (c.rake_id === id) c.rake_id = null; }); d.complaints.forEach(c => { if (c.rake_id === id) c.rake_id = null; }); demo.save(d); return; }
      const { error } = await sb.from('rakes').delete().eq('id', id); if (error) throw error;
    },
    async setCoachRake(coachId, rakeId) { return Store.saveCoach({ id: coachId, rake_id: rakeId || null }); },
    async addComplaint(c) {
      const me = await Store.session();
      if (!LIVE) { const d = demo.load(); d.complaints.push(Object.assign({ id: d.nid.comp++, status: 'open', reported_by: me.id, reported_at: new Date().toISOString(), closed_at: null, resolution: null }, c)); demo.save(d); return; }
      const { error } = await sb.from('complaints').insert(c); if (error) throw error;
    },
    async updateComplaint(id, patch) {
      if (!LIVE) { const d = demo.load(); Object.assign(d.complaints.find(x => x.id === id), patch); demo.save(d); return; }
      const { error } = await sb.from('complaints').update(patch).eq('id', id); if (error) throw error;
    },
    async deleteComplaint(id) {
      if (!LIVE) { const d = demo.load(); d.complaints = d.complaints.filter(x => x.id !== id); demo.save(d); return; }
      const { error } = await sb.from('complaints').delete().eq('id', id); if (error) throw error;
    },
    async updatePassword(pw) {
      if (!LIVE) throw new Error('Demo mode: password cannot be changed.');
      const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw error;
    },
    async deleteCoach(id) {                     // admin only; also removes the coach's jobs and readings (cascade)
      if (!LIVE) { const d = demo.load(); d.coaches = d.coaches.filter(c => c.id !== id); const js = d.jobs.filter(j => j.coach_id === id).map(j => j.id); d.jobs = d.jobs.filter(j => j.coach_id !== id); d.measurements = d.measurements.filter(m => m.coach_id !== id && !js.includes(m.job_id)); demo.save(d); return; }
      const { error } = await sb.from('coaches').delete().eq('id', id); if (error) throw error;
    },
    async deleteParam(id) {                     // admin only; its readings are removed too (cascade)
      if (!LIVE) { const d = demo.load(); d.parameters = d.parameters.filter(p => p.id !== id); d.measurements = d.measurements.filter(m => m.parameter_id !== id); demo.save(d); return; }
      const { error } = await sb.from('parameters').delete().eq('id', id); if (error) throw error;
    },
    async deleteJob(id) {                       // admin only (row-level security); measurements go with it
      if (!LIVE) { const d = demo.load(); d.jobs = d.jobs.filter(j => j.id !== id); d.measurements = d.measurements.filter(m => m.job_id !== id); demo.save(d); return; }
      const { error } = await sb.from('jobs').delete().eq('id', id); if (error) throw error;
    },
    demoUsers() { return demo.load().users; }
  };
  g.Store = Store;
})(window);
