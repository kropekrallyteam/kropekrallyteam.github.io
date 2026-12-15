// Fizyka Kropka – WSPÓLNA dla gry i pośrednika (Google Apps Script).
// Bez biblioteki 3D i bez strony (DOM): ten sam plik liczy przejazd w przeglądarce i na serwerze,
// więc te same klawisze (powtórka) dają dokładnie ten sam czas.
// Uwaga: każda zmiana, która wpływa na czas przejazdu, wymaga podniesienia KRT_FIZYKA_WERSJA.
var KRT_FIZYKA_WERSJA = 2;
var KRT_DT = 1 / 60;
var KRT_P = Object.freeze({vmax:160,przysp:6.48,hamulec:19,skret:2.5,przyczep:7.0,przyczepDrift:1.9,przyczepReczny:0.9,progDriftu:0.22,odzysk:0.3,pobocze:1.2,bandaStrata:0.15});

// Skrzynia (tylko rajdy z wyborem skrzyni): km/h przy 7000 obr./min na biegach 1–6; kod z rajdu = +10% przyspieszenia i +10% v max (dłuższe przełożenia)
var KRT_BIEGI = [45, 70, 93, 115, 138, 160], KRT_KOD = 1.1;

// T – dane trasy (np. TRASA_BRZYSKA_2026), zd – zdarzenia dla gry (dźwięk, komunikaty); pośrednik może ich nie podawać
function KRT_SYMULACJA(T, zd) {
  zd = zd || {};
  var P = KRT_P, DT = KRT_DT;
  var N = T.N, DS = T.DS, START_I = T.START_I, META_I = T.META_I, IB = T.IB, CH_I = T.CH_I, SZ_ODST = T.SZ_ODST, SZ_GLEB = T.SZ_GLEB, RD0 = T.RD0, MOST_POL = T.MOST_POL, MOST_ZWEZ = T.MOST_ZWEZ, IB2 = T.IB2 == null ? -1 : T.IB2, H2 = T.H2 || 0, TRAWA = T.trawa == null ? 0.7 : T.trawa, SYF = T.syf || [], SYF_G = T.syfG || 0.8, PODB = T.podbicia || [], SZ_ODWR = T.SZ_ODWR ? -1 : 1, SZ0 = T.szer ? T.szer[0] : 1, SZ1 = T.szer ? T.szer[1] : 0.5;   // SYF: [[od_i,do_i,strona]] żwir po wewnętrznej (przyczepność -10%); SZ_ODWR: szykana z pierwszymi oponami po prawej   // TRAWA: przyczepność boczna na trawie (domyślnie 0,7 jak na poboczu; zawody – ślisko)   // IB2/H2: opcjonalna druga, delikatna hopka (trasy bez niej – bez zmian)
  function naBruku(x, z) { for (var a = 0; a < BRU.r.length; a++) { var r = BRU.r[a], d = Math.hypot(x - r[0], z - r[1]); if (d > r[2] && d < r[3]) return true; }
    for (var b = 0; b < BRU.p.length; b++) { var P = BRU.p[b], w = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) w = !w; if (w) return true; } return false; }
  var WAR = T.war || null;   // {tlo, kol, sn, snk, latki:[{x,z,w,h,d}]}: przyczepność poza koleiną / w koleinie na zwykłej jezdni i na stałym śniegu
  function wagaSniegu(x, z) {
    var m = 0;
    for (var k = 0; k < WAR.latki.length; k++) {
      var L = WAR.latki[k], u = x - L.x, w = z - L.z; if (u < 0 || w < 0 || u >= L.w - 1 || w >= L.h - 1) continue;
      var a = Math.floor(u), b = Math.floor(w), p = b * L.w + a, q = p + L.w; u -= a; w -= b;
      m = Math.max(m, ((L.d.charCodeAt(p) * (1 - u) + L.d.charCodeAt(p + 1) * u) * (1 - w) + (L.d.charCodeAt(q) * (1 - u) + L.d.charCodeAt(q + 1) * u) * w - 48) / 60);
    }
    return m;
  }
  function chwytWar(x, z, off) {
    var r = Math.max(0, Math.min(1, (2 - Math.abs(off)) / 1.2)), w = wagaSniegu(x, z); r = r * r * (3 - 2 * r);
    return (WAR.tlo + (WAR.kol - WAR.tlo) * r) * (1 - w) + (WAR.sn + (WAR.snk - WAR.sn) * r) * w;
  }
  var PX = T.px, PZ = T.pz, DX = T.dx, DZ = T.dz, KRAW = T.kraw || null, SCI = T.sciany || null, BRU = T.bruk || null, CHW = T.chwyt || null, SZP = T.szykany || null, BRM = T.bramki || null;   // CHW: mnożnik przyczepności w próbce (lód/śnieg); SZP: przeszkody szykan [x,z,r]   // KRAW: trasy miejskie – [lewa, prawa] odległość krawężnika od osi w każdej próbce (krawężnik = ściana, bez pobocza)
  // normalne drogi liczone jak w grze (wektor (-dz,0,dx) znormalizowany)
  var NX = new Array(N + 1), NZ = new Array(N + 1);
  for (var i = 0; i <= N; i++) { var x = -DZ[i], z = DX[i]; var L = Math.sqrt(x * x + 0 * 0 + z * z) || 1; var k = 1 / L; NX[i] = x * k; NZ[i] = z * k; }
  function wDrogi(i) { var t = Math.max(0, Math.min(1, (i - START_I) / (META_I - START_I))); return RD0 * (SZ0 + (SZ1 - SZ0) * t); }   // szerokość: SZ0 na starcie, SZ1 na mecie (domyślnie 1 i 0,5)
  function hy(i) { var d = (i - IB) * DS, H = 1.0, y = 0; if (d > -10 && d < 8) y = d < 0 ? H * (d + 10) / 10 : H * (1 - d / 8);
    if (IB2 >= 0) { var e = (i - IB2) * DS; if (e > -12 && e < 9) y += e < 0 ? H2 * (e + 12) / 12 : H2 * (1 - e / 9); }
    for (var b = 0; b < PODB.length; b++) { var f = (i - PODB[b]) * DS; if (f > -3 && f < 3) y += 0.15 * (1 - Math.abs(f) / 3); }   // krótkie podbicia 15 cm z akcelerometru GoPro
    return y; }
  function ev(n, a) { if (n === 'kara5') { if (S.k5) return; S.k5 = true; S.kara += 300; }   // 5 minut najwyżej raz na próbę (decyzja użytkownika 15.12)
    if (zd[n]) zd[n](a); }

  var S = {
    stan: 'menu', czas: 0, kara: 0, meta: false,
    A: {x:0,z:0,y:0,h:0,vx:0,vz:0,vy:0,skretW:0,dryf:false,poslizg:0,idx:0,wPowietrzu:false,lastGy:0,lastVyG:0,blokHopy:0,droga:0,we:null},
    START: {faza:'czeka', t:0, trzymaj:false, falstart:false},
    trafione: new Set(),
    szT: (T.szykany || []).map(function () { return -9; }),
    SEP: T.separatory.map(function (s) { return {x:s[0], z:s[1], t:-9}; }),
    ost: {v:0, fx:0, fz:0, rx:0, rz:0, we:null},   // dane ostatniego kroku – dla efektów w grze (ślady, kurz)
    wDrogi: wDrogi, hy: hy, NX: NX, NZ: NZ
  };
  var A = S.A, START = S.START;
  // skrz: 0 automat (jak zawsze), 1 półautomat (kierowca zmienia, auto pilnuje odcięcia i za niskich obrotów), 2 manual (R, N, 1–6, bez pomocy); kod: premia +10%
  S.skrz = 0; S.kod = false; S.bieg = 1;
  S.opcje = function (o) { S.skrz = o && (o.skrz === 1 || o.skrz === 2) ? o.skrz : 0; S.kod = !!(o && o.kod); };
  S.obroty = function (b, vms) { return 7000 * Math.max(0, vms) * 3.6 / (KRT_BIEGI[Math.max(1, b) - 1] * (S.kod ? KRT_KOD : 1)); };
  function bieg(d, vL) { var nb = S.bieg + d; if (nb > 6 || nb < (S.skrz === 2 ? -1 : 1)) return;
    if (nb === -1 && vL > 1) { ev('zgrzyt', 'R'); return; }                                 // wsteczny dopiero po zatrzymaniu
    if (nb >= 1 && d < 0 && S.obroty(nb, vL) > 7600) { ev('zgrzyt', nb); return; }          // redukcja przy za dużej prędkości nie wchodzi
    S.bieg = nb; S.zmT = 0.1; ev('bieg', nb); }
  function skrzynia(WE) { var vL = -A.vx * Math.sin(A.h) - A.vz * Math.cos(A.h), w = !!WE.wyzej, n = !!WE.nizej; S.zmT = Math.max(0, S.zmT - DT);
    if (w && !S.wyP) bieg(1, vL); else if (n && !S.niP) bieg(-1, vL); S.wyP = w; S.niP = n;
    if (S.skrz === 1 && !S.zmT) { var r = S.obroty(S.bieg, vL); if (r > 6950 && S.bieg < 6) bieg(1, vL); else if (r < 1300 && S.bieg > 1) bieg(-1, vL); } }
  // ciąg na biegu: za niskie obroty = słabo, 4300–6700 = najlepiej, powyżej 7000 odcięcie; dobrze zmieniane biegi dają tyle co automat
  function ciag(vL) { if (S.bieg < 1 || S.zmT) return 0; var r = S.obroty(S.bieg, vL); if (r > 7000) return 0; if (S.bieg > 1 && r < 3200) return 0.35 + 0.65 * r / 3200; return r > 4300 && r < 6700 ? 1.06 : 1; }

  S.nowyPrzejazd = function () {
    var i = START_I - 5;
    A.x = PX[i]; A.z = PZ[i]; A.y = 0; A.h = Math.atan2(-DX[i], -DZ[i]); A.vx = A.vz = A.vy = 0; A.skretW = 0; A.dryf = false; A.poslizg = 0; A.idx = i; A.wPowietrzu = false; A.lastGy = 0; A.lastVyG = 0; A.blokHopy = 0; A.droga = 0; A.we = null;
    S.czas = 0; S.kara = 0; S.trafione.clear(); S.nitka = {max:i, wstecz:0, poza:false, kary:0}; S.bk = 0; S.bkPr = null; S.bkGot = false; S.bkTr = false; S.bkDot = false; S.bkMax = 0; S.bkT = -9; S.krT = -9; S.naCh = false; S.k5 = false; S.chG = null; S.br = 0; S.brPx = null; S.brZla = false; S.brO = null; S.brK = -9; for (var j2 = 0; j2 < S.szT.length; j2++) S.szT[j2] = -9; for (var j = 0; j < S.SEP.length; j++) S.SEP[j].t = -9;
    START.faza = 'czeka'; START.t = 0; START.trzymaj = false; START.falstart = false; S.bieg = 1; S.zmT = 0; S.wyP = false; S.niP = false; S.meta = false; S.stan = 'odliczanie';
  };

  // procedura startu: ręczny → 5 czerwonych co 1 s → zielone po 6 s; puszczenie ręcznego z gazem przed zielonym = falstart (+10 s)
  S.startKrok = function (we) {
    if (S.stan !== 'odliczanie') return;
    if (START.faza === 'czeka') { if (we.reczny) { START.faza = 'swiatla'; START.t = 0; } return; }
    START.t += DT;
    if (!we.reczny && we.gaz) { START.falstart = true; S.kara += 10; S.stan = 'jazda'; S.czas = 0; START.trzymaj = false; ev('falstart'); }
    else if (START.t >= 6) { S.stan = 'jazda'; S.czas = 0; START.trzymaj = we.reczny; ev('zielone'); }
  };

  S.krok = function (WE) {
    var sk = S.stan === 'meta' ? 0 : S.skrz; if (sk) skrzynia(WE);   // po mecie auto dojeżdża samo – automat
    if (S.stan === 'odliczanie' || (S.stan === 'jazda' && START.trzymaj)) {
      A.vx = A.vz = 0; if (START.trzymaj && !WE.reczny) START.trzymaj = false;
      if (S.stan === 'jazda') S.czas += DT;   // czas biegnie od zapalenia zielonego, także gdy kierowca jeszcze trzyma ręczny
      return;
    }
    // po mecie sterowanie dalej z wejścia (gra podaje dojazd do mety STOP); wynik i powtórka kończą się na linii mety
    var we = (S.stan === 'jazda' || S.stan === 'meta') ? WE : {gaz:false, ham:true, skret:0, reczny:false}; A.we = we;
    var vmax = P.vmax / 3.6;
    A.skretW += Math.max(-DT * 7, Math.min(DT * 7, we.skret - A.skretW));
    var fx = -Math.sin(A.h), fz = -Math.cos(A.h), rx = -fz, rz = fx;
    var vL = A.vx * fx + A.vz * fz, vB = A.vx * rx + A.vz * rz;
    var v = Math.hypot(A.vx, A.vz);
    var si = A.idx; var off = (A.x - PX[si]) * NX[si] + (A.z - PZ[si]) * NZ[si]; var poza = !KRAW && Math.abs(off) > wDrogi(A.idx) / 2 + 0.8, trawa = !KRAW && Math.abs(off) > wDrogi(A.idx) / 2 + 2.2;
    if (!A.wPowietrzu) {
      var ks = Math.min(1, v / 7) * (1 - 0.35 * Math.min(1, v / vmax)) * (we.reczny ? 1.35 : 1) * (A.dryf ? 1.15 : 1);
      A.h += A.skretW * P.skret * ks * DT * (vL < -0.5 ? -1 : 1);
      var ch = CHW ? CHW[A.idx] : 1; if (WAR) { ch = chwytWar(A.x, A.z, off); if (BRU && naBruku(A.x, A.z)) ch *= 0.82; if (S.chG === null) S.chG = ch; S.chG += (ch - S.chG) * Math.min(1, DT / 0.2); ch = S.chG; }   // śnieg z mapy, koleiny, kostka o stopień bardziej śliska; zmiana nawierzchni zawsze płynna (0,2 s)
      var km = S.kod ? KRT_KOD : 1;
      if (we.gaz && sk && S.bieg < 0) { if (vL > -8) vL = Math.max(-8, vL - 4 * (0.45 + 0.55 * ch) * DT); }
      else if (we.gaz) vL += P.przysp * km * (sk ? ciag(vL) : 1) * Math.max(0, 1 - Math.max(0, vL) / (vmax * km)) * (poza ? 0.6 : 1) * (0.45 + 0.55 * ch) * DT;
      if (sk && S.bieg > 0 && S.obroty(S.bieg, vL) > 7150) vL -= 6 * DT;   // za wysokie obroty: silnik hamuje
      if (sk === 2 && !we.gaz && !we.ham && !we.reczny) { if (S.bieg === -1 && vL > -1.4) vL = Math.max(-1.4, vL - 1.2 * DT); else if ((S.bieg === 1 || S.bieg === 2) && vL < 1.6) vL = Math.min(1.6, vL + 1.2 * DT); }   // manual na biegu: auto powoli się toczy; na N stoi
      if (we.ham && sk === 2) { var hd2 = P.hamulec * ch * DT; vL = Math.abs(vL) <= Math.max(0.05, hd2) ? 0 : vL - Math.sign(vL) * hd2; }   // manual: hamulec tylko hamuje, do tyłu jedzie bieg R
      else if (we.ham) { if (vL > 0.3) vL -= P.hamulec * ch * DT; else if (S.stan === 'jazda') vL = Math.max(-8, vL - 5 * DT); else vL = 0; }
      if (sk && S.bieg === 0) { if (!we.ham) vL *= 1 - 0.05 * DT; }   // luz: auto toczy się swobodnie
      else if (!we.gaz && !we.ham) vL *= 1 - 0.25 * DT;
      if (!we.gaz) vL *= 1 - 0.012 * DT * Math.abs(vL) / 10;
      if (poza) { var kp = P.pobocze / 1.2, vlim = (trawa ? 45 : 80) / 3.6, dec = (trawa ? 9 : 4.5) * kp; if (Math.abs(vL) > vlim) vL -= Math.sign(vL) * Math.min(Math.abs(vL) - vlim, dec * 1.6 * DT); vL -= Math.sign(vL) * Math.min(Math.abs(vL), dec * 0.35 * DT); }
      A.poslizg = Math.atan2(vB, Math.max(1, Math.abs(vL)));
      if (Math.abs(A.poslizg) > P.progDriftu || we.reczny) A.dryf = v > 6; else if (Math.abs(A.poslizg) < 0.07) A.dryf = false;
      var g = we.reczny ? P.przyczepReczny : A.dryf ? P.przyczepDrift : P.przyczep;
      if (A.dryf && A.skretW * Math.sign(-vB) > 0.3) g *= 1.6;
      if (A.dryf && we.gaz) g *= 0.85;
      if (poza) g *= trawa ? TRAWA : 0.7;
      g *= ch;
      // żwir od pobocza: zewnętrzne ~60% wewnętrznej połowy drogi; przyczepność ×0,8 (−20%)
      for (var q = 0; q < SYF.length; q++) { if (A.idx >= SYF[q][0] && A.idx <= SYF[q][1] && off * SYF[q][2] > wDrogi(A.idx) * 0.2) { g *= SYF_G; break; } }
      var vB2 = vB * Math.exp(-g * DT); var vPrzed = Math.hypot(vL, vB); vL += Math.sign(vL || 1) * Math.abs(vB - vB2) * P.odzysk; vB = vB2;
      var vPo = Math.hypot(vL, vB); if (vPo > vPrzed && vPo > 0.01) { var kk = vPrzed / vPo; vL *= kk; vB *= kk; }
      if (A.dryf || we.reczny) vL *= 1 - Math.min(0.6, Math.abs(A.poslizg)) * 0.45 * DT;
      A.vx = fx * vL + rx * vB; A.vz = fz * vL + rz * vB;
    }
    A.x += A.vx * DT; A.z += A.vz * DT; A.droga = (A.droga || 0) + (A.vx * (-Math.sin(A.h)) + A.vz * (-Math.cos(A.h))) * DT;
    // śledzenie najbliższej próbki trasy
    var b = A.idx, bd = 1e9; for (var i2 = Math.max(0, A.idx - (KRAW ? 6 : 30)); i2 <= Math.min(N, A.idx + (KRAW ? 14 : 60)); i2++)   /* trasy miejskie: wąskie okno – indeks nie przeskakuje na inny przejazd tego samego miejsca (beczka, ronda) */ { var d = (PX[i2] - A.x) ** 2 + (PZ[i2] - A.z) ** 2; if (d < bd) { bd = d; b = i2; } }
    // beczka: od wjazdu w jej strefę liczy się kąt objechania, nie najbliższa próbka (dowolny promień kółek); wyjazd > 14 m od beczki zamyka próbę
    var BK = T.beczka || null; if (BK && S.stan === 'jazda') { var bx = A.x - BK.x, bz = A.z - BK.z, bl = Math.hypot(bx, bz);
      if (!S.bkGot && !S.bkTr && b >= BK.od - 4 && bl < 13) { S.bkTr = true; S.bkPr = Math.atan2(bx, bz); S.bk = 0; S.bkMax = 0; ev('beczkaStart'); }
      if (S.bkTr) { var gb = Math.atan2(bx, bz); S.bk += (((gb - S.bkPr + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * BK.kier; S.bkPr = gb; if (S.bk > S.bkMax) S.bkMax = S.bk;
        var bi = Math.max(0, A.idx - BK.od); while (bi < BK.kat.length - 1 && BK.kat[bi] < S.bkMax) bi++; b = BK.od + bi;
        if (bl > 22) { S.bkTr = false; S.bkGot = true; b = BK.doo; bd = 1e9; for (var i3 = BK.doo - 8; i3 <= BK.doo + 40; i3++) { var d3 = (PX[i3] - A.x) ** 2 + (PZ[i3] - A.z) ** 2; if (d3 < bd) { bd = d3; b = i3; } }
          if (S.bk < BK.min) { S.nitka.kary++; S.brZla = true; S.brK = -9; ev('kara5', 'beczka'); } else ev('beczkaOk'); } }
      var br = BK.r + 0.95; if (bl < br) { var bu = bx / (bl || 1), bw = bz / (bl || 1); A.x = BK.x + bu * br; A.z = BK.z + bw * br; var bv = A.vx * bu + A.vz * bw; if (bv < 0) { A.vx -= bu * bv * 1.2; A.vz -= bw * bv * 1.2; }
        if (S.czas - S.bkT > 0.6) { S.bkT = S.czas; A.vx *= 0.75; A.vz *= 0.75; ev('uderzenie', Math.max(3, Math.hypot(A.vx, A.vz))); } if (!S.bkDot) { S.bkDot = true; S.kara += 5; ev('beczka5'); } } }
    A.idx = b;
    // bramki na całą szerokość drogi: kolejność ma znaczenie, tor jazdy nie; minięta bramka albo wjazd w niewłaściwą część trasy → KARA 5 MINUT
    if (BRM && S.stan === 'jazda') { var qx0 = S.brPx, qz0 = S.brPz; S.brPx = A.x; S.brPz = A.z;
      // linia innego przejazdu przecięta tylko na chwilę (obrót, wyjazd spod krawężnika) to jeszcze nie błąd: kara po 15 m dalszej jazdy albo na następnej obcej linii; powrót za linię kasuje sprawę
      var zlaNitka = function () { S.brK = S.brO.k; S.brO = null; S.brZla = true; S.nitka.kary++; ev('kara5', 'nitka'); };
      if (S.brO && qx0 !== null) { var GO = BRM[S.brO.k]; S.brO.d += Math.hypot(A.x - qx0, A.z - qz0); if ((A.x - GO[7]) * GO[5] + (A.z - GO[8]) * GO[6] < 0) S.brO = null; else if (S.brO.d > 15) zlaNitka(); }
      if (qx0 !== null && !S.bkTr) for (var bi2 = 0; bi2 < BRM.length; bi2++) { var G = BRM[bi2]; if (Math.abs(A.x - G[7]) > 26 || Math.abs(A.z - G[8]) > 26) continue;
        var mx = A.x - qx0, mz = A.z - qz0; if (mx * G[5] + mz * G[6] <= 0) continue; var gx = G[2] - G[0], gz = G[3] - G[1], DD = mx * gz - mz * gx; if (Math.abs(DD) < 1e-12) continue;
        var wx0 = G[0] - qx0, wz0 = G[1] - qz0, ta = (wx0 * gz - wz0 * gx) / DD, tb = (wx0 * mz - wz0 * mx) / DD; if (ta <= 0 || ta > 1 || tb < -0.1 || tb > 1.1) continue;
        if (bi2 === S.br) { if (T.beczka && !S.bkGot && G[4] > T.beczka.od) { S.bkGot = true; S.nitka.kary++; ev('kara5', 'beczka'); } S.br++; S.brZla = false; S.brO = null; if (Math.abs(A.idx - G[4]) * DS > 8) { A.idx = G[4]; S.nitka.max = G[4]; S.nitka.wstecz = 0; } continue; }
        if (bi2 < S.br || Math.sin(A.h) * G[5] + Math.cos(A.h) * G[6] > 0) continue; /* cudza bramka przejechana tyłem (cofnięcie po stłuczce) się nie liczy */ var tu = false; for (var jn = Math.max(0, S.br - 2); jn <= Math.min(BRM.length - 1, S.br + 1); jn++) { if (jn === bi2) continue; var H2b = BRM[jn]; if (Math.hypot(H2b[7] - G[7], H2b[8] - G[8]) < 24 && H2b[5] * G[5] + H2b[6] * G[6] > 0.3) tu = true; }
        var dal = !tu && !S.brZla && (G[4] - A.idx) * DS > 60;   // linia następnego przejazdu tędy (np. obrót przy rondzie): też 15 m na poprawkę
        if (bi2 <= S.br + 2 && !dal) { S.br = bi2 + 1; S.brO = null; if (!S.brZla) { S.brZla = true; S.nitka.kary++; ev('kara5', 'nitka'); } S.brZla = false; }
        else if (!tu && !S.brZla && !S.brO) S.brO = {k: bi2, d: 0};
        else if (!tu) { if (S.brO) { if (bi2 === S.brO.k) continue; zlaNitka(); } if (bi2 === S.brK + 1) { var wr = bi2; for (var jw = S.br; jw < bi2; jw++) { var HW = BRM[jw]; if (Math.hypot(HW[7] - G[7], HW[8] - G[8]) < 12 && HW[5] * G[5] + HW[6] * G[6] > 0.3) { wr = jw; break; } } /* kilka przejazdów tą samą drogą: liczy się najbliższy z nich, nie późniejszy */ var GW = BRM[wr]; S.br = wr + 1; A.idx = GW[4]; S.nitka.max = GW[4]; S.nitka.wstecz = 0; S.brZla = false; if (T.beczka && GW[4] > T.beczka.od) S.bkGot = true; } S.brK = bi2; } } }   // po karze druga bramka z rzędu w dalszej części trasy: jedziemy dalej stamtąd (jeden błąd = jedna kara)
    // pilnowanie nitki (trasy miejskie): wyjazd za krawężnik albo ucieczka wzdłuż linii > 7,5 m albo jazda pod prąd > 40 m → KARA 5 MINUT (raz na każde zdarzenie)
    if (KRAW && S.stan === 'jazda' && S.nitka && !S.bkTr) { var NT = S.nitka, sn = A.idx, offn = (A.x - PX[sn]) * NX[sn] + (A.z - PZ[sn]) * NZ[sn], dl2 = Math.hypot(A.x - PX[sn], A.z - PZ[sn]);
      var wzdl = (A.x - PX[sn]) * DX[sn] + (A.z - PZ[sn]) * DZ[sn], krb = offn < 0 ? KRAW[sn][0] : KRAW[sn][1];   // wzdłuż: auto przed/za próbką (indeks „zgubiony” = ścięcie pętli)
      var odlotTeraz = BRM ? false : SCI ? dl2 > 20 : Math.abs(wzdl) > 7.5 || Math.abs(offn) > krb + 3.0;   // +3 m: krawężnik skacze na narożnikach skrzyżowań
      NT.tOdl = odlotTeraz ? (NT.tOdl || 0) + DT : 0; var odlot = NT.tOdl > 0.5;
      if (odlot && !NT.poza) { NT.poza = true; NT.kary++; ev('kara5', 'nitka'); } else if (!odlotTeraz && dl2 < (SCI ? 10 : 4)) NT.poza = false;
      if (A.idx > NT.max) { NT.max = A.idx; NT.wstecz = 0; }
      var vt = A.vx * DX[sn] + A.vz * DZ[sn]; if (vt < -1 && !S.brZla) NT.wstecz += -vt * DT;
      if (BRM) NT.wstecz = S.brZla ? 0 : (NT.max - A.idx) * DS;   // trasy z bramkami: ile metrów auto jest ZA najdalszym miejscem (krótkie cofania po stłuczce się nie sumują)
      if (NT.wstecz > 40) { NT.wstecz = -1e9; if (BRM) NT.max = A.idx; S.brZla = true; S.brK = -9; NT.kary++; ev('kara5', vt > 0 ? 'nitka' : 'pod prąd');   /* jedzie do przodu, ale drugi raz tym samym miejscem (np. dodatkowe kółko na rondzie) */ } }
    // banda (opony / rów)
    var s2 = A.idx; var off2 = (A.x - PX[s2]) * NX[s2] + (A.z - PZ[s2]) * NZ[s2]; var GR = wDrogi(A.idx) / 2 + 3.2;
    // chodnik na trasie (T.chodnik.p): krawężnik z piątą liczbą 1 działa w jedną stronę – auto, które jest na chodniku (wjechało płaskim wjazdem), zeskakuje z niego bez straty; z ulicy to zwykła ściana
    if (T.chodnik && SCI) { var CP = T.chodnik.p, cw = false; for (var c1 = 0, c2 = CP.length - 1; c1 < CP.length; c2 = c1++) if ((CP[c1][1] > A.z) !== (CP[c2][1] > A.z) && A.x < (CP[c2][0] - CP[c1][0]) * (A.z - CP[c1][1]) / (CP[c2][1] - CP[c1][1]) + CP[c1][0]) cw = !cw;
      if (cw) S.naCh = true; else if (S.naCh) { var cd = 9; for (var c3 = 0; c3 < SCI.length; c3++) { var cq = SCI[c3]; if (!cq[4]) continue; var cx = cq[2] - cq[0], cz = cq[3] - cq[1], cu = Math.max(0, Math.min(1, ((A.x - cq[0]) * cx + (A.z - cq[1]) * cz) / (cx * cx + cz * cz))); cd = Math.min(cd, Math.hypot(A.x - cq[0] - cx * cu, A.z - cq[1] - cz * cu)); }
        if (!S.zesk && cd < 0.6) { S.zesk = true; ev('zeskok', Math.hypot(A.vx, A.vz)); } if (cd >= 0.95) S.naCh = false; }
      if (cw) S.zesk = false; }
    if (SCI) { for (var ob = 0; ob < 2; ob++) for (var w = 0; w < SCI.length; w++) { var q = SCI[w]; if (q[4] && S.naCh) continue;   // trasy z mapą: ściana = odcinki krawężników [x1,z1,x2,z2]; auto = koło 0,95 m; 2 obiegi na narożniki
        if (A.x < Math.min(q[0], q[2]) - 0.95 || A.x > Math.max(q[0], q[2]) + 0.95 || A.z < Math.min(q[1], q[3]) - 0.95 || A.z > Math.max(q[1], q[3]) + 0.95) continue;
        var qx = q[2] - q[0], qz = q[3] - q[1], qu = ((A.x - q[0]) * qx + (A.z - q[1]) * qz) / (qx * qx + qz * qz || 1); qu = qu < 0 ? 0 : qu > 1 ? 1 : qu;
        var hx = A.x - q[0] - qx * qu, hz = A.z - q[1] - qz * qu, hd = Math.hypot(hx, hz); if (hd >= 0.95 || hd < 1e-6) continue; hx /= hd; hz /= hd;
        A.x += hx * (0.95 - hd); A.z += hz * (0.95 - hd); var hv = A.vx * hx + A.vz * hz;
        if (hv < 0) { ev('uderzenie', -hv); A.vx -= hx * hv * 1.25; A.vz -= hz * hv * 1.25; var hk = 1 - P.bandaStrata * Math.min(1, -hv / 3); if (hv < -0.5 && S.czas - S.krT > 0.6) { S.krT = S.czas; hk = 1 - 0.15 - 0.6 * Math.min(1, (-hv - 0.5) / 2); } A.vx *= hk; A.vz *= hk; } } }   // uderzenie w krawężnik zabiera od 15 do 75% prędkości (raz na 0,6 s), lekkie otarcie prawie nie hamuje
    else if (KRAW) { var kl = KRAW[s2][0] - 0.85, kp = KRAW[s2][1] - 0.85, gr2 = off2 > kp ? kp : off2 < -kl ? -kl : null;   // krawężnik: środek auta 0,85 m od krawędzi
      if (gr2 !== null) { var sgk = Math.sign(off2); A.x -= NX[s2] * (off2 - gr2); A.z -= NZ[s2] * (off2 - gr2); var vk = A.vx * NX[s2] + A.vz * NZ[s2]; if (vk * sgk > 0) { ev('uderzenie', Math.abs(vk)); A.vx -= NX[s2] * vk * 1.25; A.vz -= NZ[s2] * vk * 1.25; var kk2 = 1 - P.bandaStrata; A.vx *= kk2; A.vz *= kk2; } } }
    else if (Math.abs(off2) > GR) { var sg = Math.sign(off2); A.x -= NX[s2] * (off2 - sg * GR); A.z -= NZ[s2] * (off2 - sg * GR); var vn = A.vx * NX[s2] + A.vz * NZ[s2]; if (vn * sg > 0) { ev('uderzenie', Math.abs(vn)); A.vx -= NX[s2] * vn * 1.3; A.vz -= NZ[s2] * vn * 1.3; var kb = 1 - P.bandaStrata; A.vx *= kb; A.vz *= kb; } }
    // zwężenie na mostku
    var dm = Math.abs(A.idx - IB) * DS;
    if (dm < MOST_POL + 7) { var sc = dm <= MOST_POL ? MOST_ZWEZ : MOST_ZWEZ + (wDrogi(IB) / 2 + 0.3 - MOST_ZWEZ) * (dm - MOST_POL) / 7; var GW = sc - 0.85; var sm = A.idx; var om = (A.x - PX[sm]) * NX[sm] + (A.z - PZ[sm]) * NZ[sm];
      if (Math.abs(om) > GW) { var sgm = Math.sign(om); A.x -= NX[sm] * (om - sgm * GW); A.z -= NZ[sm] * (om - sgm * GW); var vnm = A.vx * NX[sm] + A.vz * NZ[sm]; if (vnm * sgm > 0) { ev('uderzenie', Math.abs(vnm)); A.vx -= NX[sm] * vnm * 1.3; A.vz -= NZ[sm] * vnm * 1.3; var km = 1 - P.bandaStrata; A.vx *= km; A.vz *= km; } } }
    // separatory i opony: spowalniają i delikatnie odbijają (raz na 0,5 s dla danej przeszkody)
    for (var j = 0; j < S.SEP.length; j++) { var sp = S.SEP[j]; var ddx = A.x - sp.x, ddz = A.z - sp.z; if (Math.abs(ddx) > 1.6 || Math.abs(ddz) > 1.6) continue; var dd = Math.hypot(ddx, ddz);
      if (dd < 1.15 && S.czas - sp.t > 0.5) { sp.t = S.czas; var nx = ddx / (dd || 1), nz = ddz / (dd || 1); var vv = Math.hypot(A.vx, A.vz);
        A.vx = A.vx * 0.88 + nx * Math.min(2.5, vv * 0.08); A.vz = A.vz * 0.88 + nz * Math.min(2.5, vv * 0.08); ev('uderzenie', Math.max(2, vv * 0.3)); } }
    // szykany miejskie: stosy opon – bez kary, ale uderzenie zabiera ~55% prędkości (nie opłaca się ścinać)
    if (SZP) for (var zs = 0; zs < SZP.length; zs++) { var pz0 = SZP[zs]; if (Math.abs(A.idx - pz0[3]) * DS > (pz0[4] || 25)) continue; var ex = A.x - pz0[0], ez = A.z - pz0[1], rr = pz0[2] + 0.95; if (Math.abs(ex) > rr || Math.abs(ez) > rr) continue; var de = Math.hypot(ex, ez); if (de >= rr) continue;
      var ux = ex / (de || 1), uz = ez / (de || 1); A.x = pz0[0] + ux * rr; A.z = pz0[1] + uz * rr; var vn2 = A.vx * ux + A.vz * uz;
      if (vn2 < 0) { A.vx -= ux * vn2 * 1.3; A.vz -= uz * vn2 * 1.3; } if (S.czas - S.szT[zs] > 0.6) { S.szT[zs] = S.czas; A.vx *= 0.45; A.vz *= 0.45; ev('uderzenie', Math.max(3, Math.hypot(A.vx, A.vz))); } }
    // szykana: bramki z opon zajmujące pół drogi (+5 s za każdą trafioną)
    for (var gk = -1; gk <= 1; gk++) { var gi = CH_I + gk * SZ_ODST; if (Math.abs(A.idx - gi) * DS > 1.3) continue; var sgs = (gk === 0 ? 1 : -1) * SZ_ODWR; var o = (A.x - PX[gi]) * NX[gi] + (A.z - PZ[gi]) * NZ[gi]; var kraw = wDrogi(gi) / 2 - wDrogi(gi) * SZ_GLEB - 0.2 - 0.9;
      if (o * sgs > kraw) { if (S.stan === 'jazda' && !S.trafione.has(gi)) { S.trafione.add(gi); S.kara += 5; ev('szykana'); } A.x -= NX[gi] * (o - sgs * kraw); A.z -= NZ[gi] * (o - sgs * kraw); var vns = A.vx * NX[gi] + A.vz * NZ[gi]; if (vns * sgs > 0) { ev('uderzenie', Math.abs(vns) + 3); A.vx -= NX[gi] * vns; A.vz -= NZ[gi] * vns; } A.vx *= 0.985; A.vz *= 0.985; } }
    // wysokość: garb mostka = hopa
    var s0 = A.idx, fIdx = A.idx + ((A.x - PX[s0]) * DX[s0] + (A.z - PZ[s0]) * DZ[s0]) / DS;
    var gy = hy(fIdx), vyG = (gy - A.lastGy) / DT;
    if (A.wPowietrzu) { A.vy -= 9.81 * DT; A.y += A.vy * DT; if (A.y <= gy) { A.y = gy; A.wPowietrzu = false; A.vx *= 0.97; A.vz *= 0.97; } }
    else { A.blokHopy = Math.max(0, (A.blokHopy || 0) - DT); if (!A.blokHopy && A.lastVyG > 0.8 && vyG < A.lastVyG - 1.2 && v > 12) { A.wPowietrzu = true; A.blokHopy = 1.0; A.vy = A.lastVyG * 1.0; A.y = gy; } else A.y = gy; }
    A.lastGy = gy; A.lastVyG = vyG;
    S.ost.v = v; S.ost.fx = fx; S.ost.fz = fz; S.ost.rx = rx; S.ost.rz = rz; S.ost.we = we;
    // czas i meta
    if (S.stan === 'jazda') { S.czas += DT; if (A.idx >= META_I && !S.meta) { if (BRM && S.br < BRM.length && !S.brZla) { S.nitka.kary++; ev('kara5', 'nitka'); } S.meta = true; S.stan = 'meta'; ev('meta'); } }
  };

  // przeliczenie całego przejazdu z powtórki: z = [[nr kroku, bity gaz1/ham2/ręczny4/bieg w górę8/w dół16, skręt], ...]
  S.odtworz = function (z, maxKrokow, opc) { if (opc) S.opcje(opc);
    maxKrokow = maxKrokow || 60 * 600;
    S.nowyPrzejazd(); var i = 0, k = 0, we = {gaz:false, ham:false, skret:0, reczny:false};
    for (k = 0; k < maxKrokow; k++) {
      while (i < z.length && z[i][0] <= k) { we = {gaz:!!(z[i][1] & 1), ham:!!(z[i][1] & 2), reczny:!!(z[i][1] & 4), wyzej:!!(z[i][1] & 8), nizej:!!(z[i][1] & 16), skret:z[i][2]}; i++; }
      S.startKrok(we); S.krok(we); if (S.meta) break;
    }
    return {meta:S.meta, czas:S.czas, kara:S.kara, razem:S.czas + S.kara, krokow:k + 1, x:A.x, z:A.z, h:A.h, wersja:KRT_FIZYKA_WERSJA};
  };
  return S;
}
