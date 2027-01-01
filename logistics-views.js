(() => {
  'use strict';

  const uiExt = {
    subtab: {},
    biltyFilter: 'ALL',
    biltyQ: '',
    podFilter: 'ALL',
    opsFilter: 'ALL',
    reportTab: 'shipments',
    activeTicketId: null,
    trendDays: 14
  };

  const tabOf = (route, def) => uiExt.subtab[route] || def;
  const setTab = (route, val) => { uiExt.subtab[route] = val; };

  function subtabsHTML(route, tabs, current) {
    return `<div class="subtabs" role="tablist">${tabs.map(([id, label, count]) =>
      `<button type="button" class="subtab${current === id ? ' is-active' : ''}" data-action="log-tab" data-route="${route}" data-tab="${id}" role="tab" aria-selected="${current === id}">${label}${count != null ? ` <span>${count}</span>` : ''}</button>`
    ).join('')}</div>`;
  }

  function statusTag(status, helpers) {
    const s = String(status || '').toUpperCase();
    const map = {
      COMPLETED: 'solid', PAID: 'solid', APPROVED: 'solid', SETTLED: 'solid', DELIVERED: 'solid', RECEIVED: 'solid', ACTIVE: 'solid', LIVE: 'solid', ACCEPTED: 'solid', CROSSED: 'solid', PRESENT: 'solid', COLLECTED: 'solid',
      IN_TRANSIT: 'pending', OUT_FOR_DELIVERY: 'pending', PENDING: 'pending', PARTIAL: 'pending', DISPATCHED: 'pending', ISSUED: 'pending', IN_PROGRESS: 'pending', UNDER_CROSSING: 'pending', HALF_DAY: 'pending', LEAVE: 'pending',
      REJECTED: 'danger', CANCELLED: 'danger', ABSENT: 'danger', STOPPED: 'muted', UNASSIGNED: 'muted', DRAFT: 'muted', NEVER: 'muted', NOT_SUBMITTED: 'muted', OPEN: 'pending'
    };
    return helpers.tagHTML(s.replace(/_/g, ' '), { variant: map[s] || 'muted' });
  }

  function renderAdminDashboard(user, ctx) {
    const { state, fmtINR, fmtDate, shortCity, icon, trucksOf } = ctx;
    const L = state.logistics;
    const totalShp = L.shipments.length;
    const pendingShp = L.shipments.filter((s) => s.status === 'PENDING' || s.status === 'UNASSIGNED').length;
    const activeTrips = L.shipments.filter((s) => ['ASSIGNED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(s.status)).length;
    const delivered = L.shipments.filter((s) => s.status === 'DELIVERED' || s.status === 'COMPLETED').length;
    const invoiced = L.invoices.reduce((a, i) => a + Number(i.totalAmount || 0), 0);
    const collected = L.payments.reduce((a, p) => a + Number(p.amount || 0), 0);
    const outstanding = Math.max(0, invoiced - collected);
    const availTrucks = state.trucks.filter((t) => t.status === 'available').length;
    const availDrivers = L.drivers.filter((d) => d.status === 'AVAILABLE').length;
    const podPending = L.shipments.filter((s) => s.pod?.status === 'PENDING' || s.pod?.status === 'NOT_SUBMITTED').length;

    const statusCounts = ['UNASSIGNED', 'ASSIGNED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'COMPLETED'].map((st) => ({
      st,
      n: L.shipments.filter((s) => s.status === st).length
    }));
    const trendBars = [2, 4, 3, 5, 3, 6, 4, 7, 5, 6, 4, 8, 6, 9].slice(-uiExt.trendDays);
    const maxBar = Math.max(...trendBars, 1);

    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">Organization control center · ${helpersSafe(L.orgSettings.orgName, ctx)}</div>
          <h1>Operations &amp; fleet overview.</h1>
          <p class="page-desc">Monitor LR/Bilty bookings, live truck GPS corridors, trip settlements, invoices, and customer KYC across Jay Govardhan.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn--outline" data-action="nav" data-route="master-data">${icon('idcard', 16)} KYC Queue (${ctx.pendingKycCount()})</button>
          <button type="button" class="btn btn--primary" data-action="log-go" data-route="bilty" data-tab="new">${icon('plus', 16)} New Bilty Entry</button>
        </div>
      </div>

      <section class="stats-grid stats-grid--4">
        <div class="stat-card"><div class="stat-card__top"><span>Total Shipments</span>${icon('fileText', 16)}</div><div class="stat-card__value">${totalShp}</div><div class="stat-card__sub">${activeTrips} active on road</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>Pending / Unassigned</span>${icon('clock', 16)}</div><div class="stat-card__value">${pendingShp}</div><div class="stat-card__sub">Ready for fleet dispatch</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>Fleet Readiness</span>${icon('truck', 16)}</div><div class="stat-card__value">${availTrucks}/${state.trucks.length}</div><div class="stat-card__sub">${availDrivers}/${L.drivers.length} drivers free</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>POD / Completed</span>${icon('check', 16)}</div><div class="stat-card__value">${delivered}</div><div class="stat-card__sub">${podPending} POD pending</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>Invoiced Freight</span>${icon('wallet', 16)}</div><div class="stat-card__value">${fmtINR(invoiced)}</div><div class="stat-card__sub">${L.invoices.length} GST invoices</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>Collected</span>${icon('check', 16)}</div><div class="stat-card__value">${fmtINR(collected)}</div><div class="stat-card__sub">${L.payments.length} receipts</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>Outstanding Dues</span>${icon('alert', 16)}</div><div class="stat-card__value">${fmtINR(outstanding)}</div><div class="stat-card__sub">Receivable ledger</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>Truck Rental Bids</span>${icon('gavel', 16)}</div><div class="stat-card__value">${state.bids.filter((b) => b.status === 'pending').length}</div><div class="stat-card__sub">${state.trucks.length} trucks listed</div></div>
      </section>

      <section class="overview-grid">
        <div class="panel">
          <div class="panel__head">
            <div><h2>Daily Booking Trend</h2><span class="muted">Last ${uiExt.trendDays} days · consignments &amp; rentals</span></div>
            <div class="btn-row">
              ${[7, 14].map((d) => `<button type="button" class="btn btn--xs ${uiExt.trendDays === d ? 'btn--primary' : 'btn--outline'}" data-action="log-trend" data-days="${d}">${d}D</button>`).join('')}
            </div>
          </div>
          <div class="mini-bars">${trendBars.map((v, idx) => `<div class="mini-bar"><span style="height:${Math.round((v / maxBar) * 100)}%"></span><small>D${idx + 1}</small></div>`).join('')}</div>
          <div class="status-mix">
            ${statusCounts.map((s) => `<div class="status-mix__row"><span>${s.st.replace(/_/g, ' ')}</span><div class="gps-item__bar"><span class="gps-item__fill" style="width:${Math.round((s.n / Math.max(totalShp, 1)) * 100)}%"></span></div><strong>${s.n}</strong></div>`).join('')}
          </div>
        </div>

        <div class="panel">
          <div class="panel__head"><div><h2>Quick Dispatch Actions</h2><span class="muted">Jump straight into daily ops</span></div></div>
          <div class="quick-actions-grid">
            <button type="button" class="qa-btn" data-action="log-go" data-route="bilty" data-tab="new">${icon('plus', 17)}<span><strong>New Bilty / LR</strong><small>4-part freight entry</small></span></button>
            <button type="button" class="qa-btn" data-action="log-go" data-route="operations" data-tab="assignments">${icon('truck', 17)}<span><strong>Assign Truck &amp; Driver</strong><small>${pendingShp} waiting dispatch</small></span></button>
            <button type="button" class="qa-btn" data-action="nav" data-route="gps">${icon('gps', 17)}<span><strong>Open Live GPS Map</strong><small>Google Maps &amp; India radar</small></span></button>
            <button type="button" class="qa-btn" data-action="nav" data-route="pod">${icon('camera', 17)}<span><strong>Verify POD Queue</strong><small>${L.shipments.filter((s) => s.pod?.status === 'PENDING').length} awaiting check</small></span></button>
            <button type="button" class="qa-btn" data-action="log-go" data-route="billing" data-tab="invoices">${icon('wallet', 17)}<span><strong>Billing &amp; Invoices</strong><small>${fmtINR(outstanding)} outstanding</small></span></button>
            <button type="button" class="qa-btn" data-action="nav" data-route="bids">${icon('gavel', 17)}<span><strong>Rental Bids Marketplace</strong><small>Customer ↔ Transporter bids</small></span></button>
          </div>
        </div>
      </section>

      <div class="panel" style="margin-top:18px;">
        <div class="panel__head">
          <div><h2>Recent LR / Bilty Shipments</h2><span class="muted">Live status, truck allocation &amp; printable documents</span></div>
          <button type="button" class="text-link" data-action="nav" data-route="bilty">View all (${totalShp}) ${icon('chevronRight', 14)}</button>
        </div>
        <div class="table-card table-card--flat">
          <table class="data-table data-table--cards">
            <thead><tr><th>LR / Shipment</th><th>Customer</th><th>Route</th><th>Truck &amp; Driver</th><th>Freight</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${L.shipments.slice(0, 6).map((s) => `
                <tr>
                  <td data-label="LR / Shipment"><strong class="mono">${ctx.esc(s.lrNumber)}</strong><div class="cell-sub">${ctx.esc(s.shipmentNumber)}</div></td>
                  <td data-label="Customer"><strong>${ctx.esc(s.customerName)}</strong><div class="cell-sub">${ctx.esc(s.paymentMode)} · ${s.weight} kg</div></td>
                  <td data-label="Route"><strong>${ctx.esc(shortCity(s.origin))} → ${ctx.esc(shortCity(s.destination))}</strong><div class="cell-sub">EDD ${ctx.esc(s.expectedDeliveryDate)}</div></td>
                  <td data-label="Truck &amp; Driver"><strong>${ctx.esc(s.vehicleNumber || 'Unassigned')}</strong><div class="cell-sub">${ctx.esc(s.driverName || 'Pending driver')}</div></td>
                  <td data-label="Freight"><strong>${fmtINR(s.charges?.totalAmount || 0)}</strong><div class="cell-sub">Bal ${fmtINR(s.charges?.balanceAmount || 0)}</div></td>
                  <td data-label="Status">${statusTag(s.status, ctx)}</td>
                  <td class="cell-action" data-label="Actions">
                    <div class="btn-row">
                      <button type="button" class="btn btn--outline btn--xs" data-action="log-print" data-kind="lr" data-id="${s.id}">LR</button>
                      <button type="button" class="btn btn--outline btn--xs" data-action="log-track-shp" data-id="${s.id}">Track</button>
                    </div>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function helpersSafe(val, ctx) { return ctx.esc(val || ''); }

  function renderBiltyPage(route, user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf(route, route === 'book-shipment' ? 'new' : 'all');
    const statuses = ['ALL', 'PENDING', 'UNASSIGNED', 'ASSIGNED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'COMPLETED'];
    const filtered = L.shipments.filter((s) => {
      if (uiExt.biltyFilter !== 'ALL' && s.status !== uiExt.biltyFilter) return false;
      if (uiExt.biltyQ) {
        const hay = `${s.lrNumber} ${s.shipmentNumber} ${s.customerName} ${s.origin} ${s.destination} ${s.vehicleNumber}`.toLowerCase();
        if (!hay.includes(uiExt.biltyQ.toLowerCase())) return false;
      }
      return true;
    });

    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Operations · Consignment Engine</div>
          <h1>LR / Bilty Entry &amp; Bookings.</h1>
          <p class="page-desc">Create GST-compliant Bilties, print LRs &amp; package barcode labels, or manage live consignments across routes.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn--outline" data-action="log-export" data-kind="shipments">${ctx.icon('fileText', 16)} Export CSV</button>
          <button type="button" class="btn btn--primary" data-action="log-tab" data-route="${route}" data-tab="new">${ctx.icon('plus', 16)} New Bilty Entry</button>
        </div>
      </div>
      ${subtabsHTML(route, [['all', 'All Bilty / Booking', L.shipments.length], ['new', 'New Bilty Entry'], ['labels', 'LR & Shipping Labels', L.shipments.length]], tab)}`;

    if (tab === 'new') {
      const nextLr = `${L.orgSettings.lrPrefix}${L.orgSettings.nextLrSeq}`;
      return `${head}
        <form class="form-card" data-form="log-bilty" novalidate>
          <div class="form-card__head"><h3>Create Lorry Receipt (Bilty)</h3><span class="mono">Next LR #${nextLr}</span></div>
          <div class="form-grid">
            <div class="field"><label>Customer / Party</label><select name="customerId" class="select">${ctx.customers().map((c) => `<option value="${c.id}">${ctx.esc(c.name)} (${ctx.esc(c.city || 'India')})</option>`).join('')}</select></div>
            <div class="field"><label>Payment Mode</label><select name="paymentMode" class="select"><option value="TBB">TBB (Auto-generates GST Invoice)</option><option value="TO_PAY">To Pay</option><option value="PAID">Paid</option></select></div>
            <div class="field"><label>Cargo Mode</label><select name="cargoMode" class="select"><option value="FTL">Full Truckload (FTL)</option><option value="Package-Wise">Package-Wise</option><option value="Item-Wise">Item-Wise</option></select></div>
            <div class="field"><label>Delivery Type</label><select name="deliveryType" class="select"><option value="Door">Door Delivery</option><option value="Godown">Godown</option><option value="Office">Branch / Office</option></select></div>
            <div class="field"><label>Origin City</label><input name="origin" class="input" required value="Jaipur, Rajasthan"></div>
            <div class="field"><label>Destination City</label><input name="destination" class="input" required value="Mumbai, Maharashtra"></div>
            <div class="field"><label>Consignor (Sender)</label><input name="senderName" class="input" required placeholder="Sender / Company name"></div>
            <div class="field"><label>Consignee (Receiver)</label><input name="receiverName" class="input" required placeholder="Receiver / Company name"></div>
            <div class="field"><label>Goods Description</label><input name="goodsName" class="input" required value="Commercial Pallet Cargo"></div>
            <div class="field"><label>Weight (kg) &amp; Pkgs</label><div class="btn-row"><input name="weight" type="number" class="input" value="12500" style="flex:1"><input name="packages" type="number" class="input" value="24" style="width:90px"></div></div>
            <div class="field"><label>Base Freight (₹)</label><input name="freight" type="number" class="input" required value="34000"></div>
            <div class="field"><label>Loading + Fuel + Other (₹)</label><input name="extras" type="number" class="input" value="2500"></div>
            <div class="field"><label>GST Type (5%)</label><select name="gstType" class="select"><option value="IGST">IGST 5% (Inter-State)</option><option value="CGST_SGST">CGST 2.5% + SGST 2.5%</option><option value="NONE">Exempt (0%)</option></select></div>
            <div class="field"><label>Advance Paid (₹)</label><input name="advance" type="number" class="input" value="5000"></div>
            <div class="field"><label>Assign Truck (Optional)</label><select name="truckId" class="select"><option value="">Leave Unassigned</option>${ctx.state.trucks.map((t) => `<option value="${t.id}">${ctx.esc(t.rcNumber)} · ${ctx.esc(t.title)}</option>`).join('')}</select></div>
            <div class="field"><label>E-Way Bill Number</label><input name="ewayBill" class="input mono" placeholder="EWB-5819..."></div>
          </div>
          <div class="form-error" data-form-error hidden></div>
          <div class="form-actions"><button type="button" class="btn btn--outline" data-action="log-tab" data-route="bilty" data-tab="all">Cancel</button><button type="submit" class="btn btn--primary">Save Bilty Entry</button></div>
        </form>`;
    }

    if (tab === 'labels') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>LR / Tracking</th><th>Consignor → Consignee</th><th>Private Marka</th><th>Packages &amp; Wt</th><th>Truck</th><th>Print Labels</th></tr></thead>
            <tbody>
              ${filtered.map((s) => `
                <tr>
                  <td data-label="LR"><strong class="mono">${ctx.esc(s.lrNumber)}</strong><div class="cell-sub">${ctx.esc(s.trackingNumber)}</div></td>
                  <td data-label="Parties"><strong>${ctx.esc(s.sender?.company || s.sender?.name)}</strong><div class="cell-sub">→ ${ctx.esc(s.receiver?.company || s.receiver?.name)}</div></td>
                  <td data-label="Marka" class="mono">${ctx.esc(s.privateMarka || 'JGRL')}</td>
                  <td data-label="Cargo">${(s.items?.[0]?.qty || 1)} Pkgs · ${s.weight} kg</td>
                  <td data-label="Truck">${ctx.esc(s.vehicleNumber || 'Unassigned')}</td>
                  <td class="cell-action" data-label="Labels">
                    <div class="btn-row">
                      <button type="button" class="btn btn--primary btn--xs" data-action="log-print" data-kind="label" data-id="${s.id}">Shipping Label</button>
                      <button type="button" class="btn btn--outline btn--xs" data-action="log-print" data-kind="lr" data-id="${s.id}">Print LR</button>
                    </div>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    return `${head}
      <div class="filter-card">
        <div class="filter-chips">${statuses.map((st) => `<button type="button" class="chip${uiExt.biltyFilter === st ? ' is-active' : ''}" data-action="log-bilty-filter" data-val="${st}">${st === 'ALL' ? `All (${L.shipments.length})` : st.replace(/_/g, ' ')}</button>`).join('')}</div>
        <div class="search-box">${ctx.icon('search', 16)}<input id="biltySearchInput" class="input" type="search" value="${ctx.esc(uiExt.biltyQ)}" placeholder="Search LR, customer, city, plate..."></div>
      </div>
      <div class="table-card">
        <table class="data-table data-table--cards">
          <thead><tr><th>LR / Bilty</th><th>Route &amp; E-Way</th><th>Sender / Receiver</th><th>Amount &amp; Mode</th><th>Truck / Driver</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${filtered.map((s) => `
              <tr>
                <td data-label="LR / Bilty"><strong class="mono">${ctx.esc(s.lrNumber)}</strong><div class="cell-sub">${ctx.esc(s.bookingDate)} · ${ctx.esc(s.cargoMode)}</div></td>
                <td data-label="Route"><strong>${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))}</strong><div class="cell-sub mono">${ctx.esc(s.ewayBillNumber || 'No EWB')}</div></td>
                <td data-label="Parties"><strong>${ctx.esc(s.sender?.company || s.sender?.name)}</strong><div class="cell-sub">→ ${ctx.esc(s.receiver?.company || s.receiver?.name)}</div></td>
                <td data-label="Amount"><strong>${ctx.fmtINR(s.charges?.totalAmount || 0)}</strong><div class="cell-sub">${ctx.esc(s.paymentMode)} · Bal ${ctx.fmtINR(s.charges?.balanceAmount || 0)}</div></td>
                <td data-label="Truck"><strong>${ctx.esc(s.vehicleNumber || 'Unassigned')}</strong><div class="cell-sub">${ctx.esc(s.driverName || 'Assign in Ops')}</div></td>
                <td data-label="Status">${statusTag(s.status, ctx)}</td>
                <td class="cell-action" data-label="Actions">
                  <div class="btn-row">
                    <button type="button" class="btn btn--outline btn--xs" data-action="log-print" data-kind="lr" data-id="${s.id}">Bilty</button>
                    <button type="button" class="btn btn--outline btn--xs" data-action="log-print" data-kind="delivery" data-id="${s.id}">DC</button>
                    <button type="button" class="btn btn--outline btn--xs" data-action="log-track-shp" data-id="${s.id}">Track</button>
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderChallanPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('challan', 'pickup');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Dispatch &amp; Branch Desk</div>
          <h1>Challan, Crossing &amp; Gate Pass.</h1>
          <p class="page-desc">Manage Pickup Challans (Own &amp; Market fleet), Delivery Challans, Crossing memos with Katt rates, and branch Gate Passes.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn--primary" data-action="log-tab" data-route="challan" data-tab="new-pickup">${ctx.icon('plus', 16)} New Pickup Challan</button>
        </div>
      </div>
      ${subtabsHTML('challan', [
        ['pickup', 'Pickup Challan Book', L.pickupChallans.length],
        ['new-pickup', '+ Challan Entry'],
        ['delivery', 'Delivery Challan', L.shipments.length],
        ['crossing', 'Crossing Book & Entry', L.crossings.length],
        ['gatepass', 'Gate Pass Book & Entry', L.gatePasses.length]
      ], tab)}`;

    if (tab === 'new-pickup') {
      return `${head}
        <form class="form-card" data-form="log-pickup-challan" novalidate>
          <div class="form-card__head"><h3>New Pickup / Dispatch Challan</h3><span class="mono">PC-2026-0${121 + L.pickupChallans.length}</span></div>
          <div class="form-grid">
            <div class="field"><label>Fleet Mode</label><select name="fleetMode" class="select"><option value="OWN">Own Fleet (Self)</option><option value="MARKET">Market Fleet (Transporter)</option></select></div>
            <div class="field"><label>Challan Type</label><select name="challanType" class="select"><option>Branch Dispatch</option><option>Pickup Run</option><option>Local Delivery</option></select></div>
            <div class="field"><label>Attach LR / Bilty</label><select name="lrNumber" class="select">${L.shipments.map((s) => `<option value="${ctx.esc(s.lrNumber)}">${ctx.esc(s.lrNumber)} (${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))})</option>`).join('')}</select></div>
            <div class="field"><label>Assigned Vehicle</label><select name="vehicleNumber" class="select">${ctx.state.trucks.map((t) => `<option value="${ctx.esc(t.rcNumber)}">${ctx.esc(t.rcNumber)} · ${ctx.esc(t.title)}</option>`).join('')}</select></div>
            <div class="field"><label>Driver Name</label><input name="driverName" class="input" required value="Vikram Singh"></div>
            <div class="field"><label>Truck Hire / Settlement (₹)</label><input name="hireCharge" type="number" class="input" required value="22000"></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn btn--primary">Save Dispatch Challan</button></div>
        </form>`;
    }

    if (tab === 'delivery') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>LR No.</th><th>Origin → Dest</th><th>Consignee</th><th>Vehicle</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${L.shipments.map((s) => `
                <tr>
                  <td data-label="LR"><strong class="mono">${ctx.esc(s.lrNumber)}</strong></td>
                  <td data-label="Route">${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))}</td>
                  <td data-label="Consignee">${ctx.esc(s.receiver?.company || s.receiver?.name)}</td>
                  <td data-label="Vehicle">${ctx.esc(s.vehicleNumber || 'Pending')}</td>
                  <td data-label="Status">${statusTag(s.status, ctx)}</td>
                  <td class="cell-action" data-label="Action"><button type="button" class="btn btn--outline btn--xs" data-action="log-print" data-kind="delivery" data-id="${s.id}">Print Delivery Challan</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (tab === 'crossing') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Crossing Book (${L.crossings.length})</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>Memo</th><th>GR / Mode</th><th>Connecting Transport</th><th>Our Freight / Katt</th><th>Status</th></tr></thead>
                <tbody>
                  ${L.crossings.map((c) => `
                    <tr>
                      <td data-label="Memo"><strong class="mono">${ctx.esc(c.memoNumber)}</strong><div class="cell-sub">${c.date} · ${c.type}</div></td>
                      <td data-label="GR">${ctx.esc(c.grNumber)}<div class="cell-sub">${c.packages} Pkgs · ${c.weight} kg</div></td>
                      <td data-label="Transport"><strong>${ctx.esc(c.connectingTransport)}</strong><div class="cell-sub">Dest: ${ctx.esc(c.destStation)}</div></td>
                      <td data-label="Commercials">${ctx.fmtINR(c.ourFreight)}<div class="cell-sub">Katt ${ctx.fmtINR(c.kattAmount)} (${ctx.esc(c.kattMode)})</div></td>
                      <td data-label="Status">${statusTag(c.status, ctx)}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-crossing" novalidate>
            <div class="form-card__head"><h3>New Crossing Entry</h3></div>
            <div class="form-grid">
              <div class="field"><label>Type</label><select name="type" class="select"><option value="OUTWARD">Outward Crossing</option><option value="INWARD">Inward Crossing</option></select></div>
              <div class="field"><label>GR / LR Number</label><select name="grNumber" class="select">${L.shipments.map((s) => `<option value="${ctx.esc(s.lrNumber)}">${ctx.esc(s.lrNumber)}</option>`).join('')}</select></div>
              <div class="field field--full"><label>Connecting Transport</label><input name="transport" class="input" required placeholder="e.g. Rajasthan Express Carriers"></div>
              <div class="field"><label>Destination Station</label><input name="dest" class="input" required value="Indore"></div>
              <div class="field"><label>Our Freight (₹)</label><input name="ourFreight" type="number" class="input" value="18000"></div>
              <div class="field"><label>Katt Mode</label><select name="kattMode" class="select"><option>Percent (%)</option><option>Per Nag</option><option>Per Kg</option><option>Custom</option></select></div>
              <div class="field"><label>Katt Value / %</label><input name="kattVal" type="number" class="input" value="5"></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Save Crossing Memo</button></div>
          </form>
        </div>`;
    }

    if (tab === 'gatepass') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Gate Pass Book (${L.gatePasses.length})</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>Pass No.</th><th>GR / Route</th><th>Consignee</th><th>Net Value</th><th>Action</th></tr></thead>
                <tbody>
                  ${L.gatePasses.map((gp) => `
                    <tr>
                      <td data-label="Pass No."><strong class="mono">${ctx.esc(gp.receiptNumber)}</strong><div class="cell-sub">${gp.entryDate}</div></td>
                      <td data-label="Route">LR #${ctx.esc(gp.grNumber)}<div class="cell-sub">${ctx.esc(gp.fromBranch)} → ${ctx.esc(gp.toBranch)}</div></td>
                      <td data-label="Consignee">${ctx.esc(gp.consignee)}<div class="cell-sub">${gp.packages} Pkgs · ${gp.weight} kg</div></td>
                      <td data-label="Net Value"><strong>${ctx.fmtINR(gp.netTotal)}</strong><div class="cell-sub">TDS ₹${gp.tds}</div></td>
                      <td class="cell-action" data-label="Action"><button type="button" class="btn btn--outline btn--xs" data-action="log-print-raw" data-kind="gatepass" data-col="gatePasses" data-id="${gp.id}">Print 2 Copies</button></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-gatepass" novalidate>
            <div class="form-card__head"><h3>New Gate Pass Entry</h3></div>
            <div class="form-grid">
              <div class="field"><label>GR / LR No.</label><select name="grNumber" class="select">${L.shipments.map((s) => `<option value="${ctx.esc(s.lrNumber)}">${ctx.esc(s.lrNumber)}</option>`).join('')}</select></div>
              <div class="field"><label>Payment Mode</label><select name="paymentMode" class="select"><option>TO_PAY</option><option>PAID</option><option>TBB</option></select></div>
              <div class="field"><label>From Branch</label><input name="fromBranch" class="input" value="Jaipur Sikar Yard"></div>
              <div class="field"><label>To Branch</label><input name="toBranch" class="input" value="Mumbai Bhiwandi"></div>
              <div class="field"><label>Freight + Labour + DD (₹)</label><input name="gross" type="number" class="input" value="18500"></div>
              <div class="field"><label>TDS Deduction (₹)</label><input name="tds" type="number" class="input" value="185"></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Save Gate Pass</button></div>
          </form>
        </div>`;
    }

    return `${head}
      <div class="table-card">
        <table class="data-table data-table--cards">
          <thead><tr><th>Challan No.</th><th>Fleet / Type</th><th>Bilty LRs</th><th>Route</th><th>Truck &amp; Driver</th><th>Hire Settlement</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${L.pickupChallans.map((pc) => `
              <tr>
                <td data-label="Challan"><strong class="mono">${ctx.esc(pc.challanNumber)}</strong><div class="cell-sub">${pc.challanDate}</div></td>
                <td data-label="Mode">${ctx.esc(pc.fleetMode)}<div class="cell-sub">${ctx.esc(pc.challanType)}</div></td>
                <td data-label="Bilties" class="mono">${ctx.esc(pc.lrNumbers.join(', '))}</td>
                <td data-label="Route">${ctx.esc(pc.origin)} → ${ctx.esc(pc.destination)}<div class="cell-sub">${pc.packages} Pkgs · ${pc.weight} kg</div></td>
                <td data-label="Vehicle"><strong>${ctx.esc(pc.vehicleNumber)}</strong><div class="cell-sub">${ctx.esc(pc.driverName)}</div></td>
                <td data-label="Hire"><strong>${ctx.fmtINR(pc.netPayable)}</strong><div class="cell-sub">Freight ${ctx.fmtINR(pc.freight)}</div></td>
                <td data-label="Status">${statusTag(pc.status, ctx)}</td>
                <td class="cell-action" data-label="Print"><button type="button" class="btn btn--outline btn--xs" data-action="log-print-raw" data-kind="challan" data-col="pickupChallans" data-id="${pc.id}">Print</button></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderOperationsPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('operations', 'assignments');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Dispatch &amp; Road Control</div>
          <h1>Operations &amp; Live GPS Control.</h1>
          <p class="page-desc">Assign trucks and drivers, advance loading/transit milestones (with Smart Geofence 90% OFD), and inspect real-time GPS.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn--primary" data-action="nav" data-route="gps">${ctx.icon('gps', 16)} Open Full GPS Map</button>
        </div>
      </div>
      ${subtabsHTML('operations', [
        ['assignments', 'Assignments', L.assignments.length],
        ['active', 'Active Trips', L.shipments.filter((s) => ['ASSIGNED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(s.status)).length],
        ['realtime', 'Realtime Entry', L.realtimeEntries.length]
      ], tab)}`;

    if (tab === 'realtime') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Daily Checkpost &amp; Seal Logs</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>Date / LR</th><th>Truck &amp; Seal</th><th>Checkpoint</th><th>Remarks</th></tr></thead>
                <tbody>
                  ${L.realtimeEntries.map((r) => `
                    <tr>
                      <td data-label="LR"><strong class="mono">${ctx.esc(r.lrNumber)}</strong><div class="cell-sub">${r.date}</div></td>
                      <td data-label="Truck"><strong>${ctx.esc(r.truckNumber)}</strong><div class="cell-sub">Seal ${ctx.esc(r.sealNo)}</div></td>
                      <td data-label="Checkpoint">${ctx.esc(r.checkpoint)}</td>
                      <td data-label="Remarks">${ctx.esc(r.remarks)}<div class="cell-sub">By ${ctx.esc(r.recordedBy)}</div></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-realtime" novalidate>
            <div class="form-card__head"><h3>Add Realtime Checkpoint Entry</h3></div>
            <div class="form-grid">
              <div class="field"><label>LR Number</label><select name="lrNumber" class="select">${L.shipments.map((s) => `<option value="${ctx.esc(s.lrNumber)}">${ctx.esc(s.lrNumber)} (${ctx.esc(s.vehicleNumber || 'Pending')})</option>`).join('')}</select></div>
              <div class="field"><label>Seal Number</label><input name="sealNo" class="input mono" value="SL-88420"></div>
              <div class="field field--full"><label>Checkpoint / Toll Plaza</label><input name="checkpoint" class="input" required placeholder="e.g. Shahjahanpur Toll NH-48"></div>
              <div class="field field--full"><label>Inspection Remarks</label><input name="remarks" class="input" required placeholder="Seal OK, tarpaulin checked"></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Record Entry</button></div>
          </form>
        </div>`;
    }

    if (tab === 'active') {
      const activeShps = L.shipments.filter((s) => ['ASSIGNED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(s.status));
      return `${head}
        <div class="cta-panel" style="margin-bottom:16px;">
          <div class="eyebrow">Smart Geofence Automation</div>
          <h3>Auto Out-for-Delivery at ${L.orgSettings.gps.smartGeofenceOfdPercent}% route progress</h3>
          <p>Live GPS feed compares device/driver ping against corridor distance. Advance milestones below or view live truck coordinates in Google Maps.</p>
        </div>
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>LR &amp; Route</th><th>Truck &amp; Driver</th><th>GPS Source</th><th>Progress</th><th>Stage &amp; Milestone Action</th></tr></thead>
            <tbody>
              ${activeShps.map((s) => `
                <tr>
                  <td data-label="LR"><strong class="mono">${ctx.esc(s.lrNumber)}</strong><div class="cell-sub">${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))}</div></td>
                  <td data-label="Truck"><strong>${ctx.esc(s.vehicleNumber)}</strong><div class="cell-sub">${ctx.esc(s.driverName)} · ${s.speed} km/h</div></td>
                  <td data-label="GPS Source">${statusTag(s.gpsState, ctx)}<div class="cell-sub">${ctx.esc(s.trackingLabel)}</div></td>
                  <td data-label="Progress"><strong>${s.routeProgress}%</strong><div class="gps-item__bar" style="width:90px;margin-top:4px;"><span class="gps-item__fill" style="width:${s.routeProgress}%"></span></div></td>
                  <td class="cell-action" data-label="Action">
                    <div class="btn-row">
                      ${s.status === 'ASSIGNED' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-milestone" data-id="${s.id}" data-stage="IN_TRANSIT">Start Transit</button>` : ''}
                      ${s.status === 'IN_TRANSIT' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-milestone" data-id="${s.id}" data-stage="OUT_FOR_DELIVERY">Mark OFD</button>` : ''}
                      ${s.status === 'OUT_FOR_DELIVERY' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-milestone" data-id="${s.id}" data-stage="DELIVERED">Mark Delivered</button>` : ''}
                      <button type="button" class="btn btn--outline btn--xs" data-action="log-track-shp" data-id="${s.id}">Live Map</button>
                    </div>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    const ready = L.shipments.filter((s) => s.status === 'PENDING' || s.status === 'UNASSIGNED');
    return `${head}
      <div class="overview-grid">
        <div class="panel">
          <div class="panel__head"><h2>Fleet Assignments (${L.assignments.length})</h2></div>
          <div class="table-card table-card--flat">
            <table class="data-table data-table--cards">
              <thead><tr><th>LR &amp; Route</th><th>Truck</th><th>Driver</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${L.assignments.map((a) => `
                  <tr>
                    <td data-label="LR"><strong class="mono">${ctx.esc(a.lrNumber)}</strong><div class="cell-sub">${ctx.esc(a.origin)} → ${ctx.esc(a.destination)}</div></td>
                    <td data-label="Truck"><strong>${ctx.esc(a.vehicleNumber)}</strong><div class="cell-sub">${a.fleetType}</div></td>
                    <td data-label="Driver">${ctx.esc(a.driverName)}<div class="cell-sub">${ctx.esc(a.driverMobile)}</div></td>
                    <td data-label="Status">${statusTag(a.status, ctx)}</td>
                    <td class="cell-action" data-label="Action">
                      <div class="btn-row">
                        ${a.status === 'PENDING' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-assign-status" data-id="${a.id}" data-status="ACCEPTED">Accept</button>` : ''}
                        ${a.status !== 'RELEASED' ? `<button type="button" class="btn btn--outline btn--xs" data-action="log-assign-status" data-id="${a.id}" data-status="RELEASED">Release</button>` : ''}
                      </div>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <form class="form-card" data-form="log-assign" novalidate>
          <div class="form-card__head"><h3>Dispatch &amp; Assign Vehicle (${ready.length} waiting)</h3></div>
          <div class="form-grid">
            <div class="field field--full"><label>Shipment / LR</label><select name="shipmentId" class="select">${L.shipments.map((s) => `<option value="${s.id}">${ctx.esc(s.lrNumber)} · ${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))} (${s.status})</option>`).join('')}</select></div>
            <div class="field field--full"><label>Truck (Owned / Hired)</label><select name="vehicleNumber" class="select">${ctx.state.trucks.map((t) => `<option value="${ctx.esc(t.rcNumber)}">${ctx.esc(t.rcNumber)} · ${ctx.esc(t.title)} (OWN)</option>`).join('')}${L.hiredVehicles.map((h) => `<option value="${ctx.esc(h.vehicleNumber)}">${ctx.esc(h.vehicleNumber)} · ${ctx.esc(h.truckType)} (MARKET)</option>`).join('')}</select></div>
            <div class="field field--full"><label>Driver</label><select name="driverId" class="select">${L.drivers.map((d) => `<option value="${d.id}">${ctx.esc(d.name)} (${ctx.esc(d.mobile)})</option>`).join('')}</select></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn btn--primary">Assign &amp; Dispatch</button></div>
        </form>
      </div>`;
  }

  function renderManifestPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('manifest', 'manifests');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Line-haul, DRS &amp; Transit</div>
          <h1>Manifests, Local DRS &amp; Unloading.</h1>
          <p class="page-desc">Consolidate LRs into Truck Manifests, dispatch Delivery Run Sheets (DRS), and settle inward lorry unloading manifests.</p>
        </div>
      </div>
      ${subtabsHTML('manifest', [['manifests', 'Truck Manifests', L.manifests.length], ['drs', 'Local Deliveries (DRS)', L.drsList.length], ['unloading', 'Transit Unloading', L.unloadings.length]], tab)}`;

    if (tab === 'drs') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Delivery Run Sheets (${L.drsList.length})</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>DRS No.</th><th>City / Area</th><th>Vehicle &amp; Driver</th><th>To Pay</th><th>POD Check</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${L.drsList.map((d) => `
                    <tr>
                      <td data-label="DRS"><strong class="mono">${ctx.esc(d.drsNumber)}</strong><div class="cell-sub">${d.date}</div></td>
                      <td data-label="City">${ctx.esc(d.city)}<div class="cell-sub">${ctx.esc(d.area)}</div></td>
                      <td data-label="Driver">${ctx.esc(d.vehicleNumber)}<div class="cell-sub">${ctx.esc(d.driverName)}</div></td>
                      <td data-label="To Pay">${ctx.fmtINR(d.totalToPay)}</td>
                      <td data-label="POD">${d.hasPendingPod ? 'Pending POD' : 'All POD OK'}</td>
                      <td data-label="Status">${statusTag(d.status, ctx)}</td>
                      <td class="cell-action" data-label="Action">${d.status !== 'COMPLETED' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-drs-close" data-id="${d.id}">Close DRS</button>` : 'Closed'}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-drs" novalidate>
            <div class="form-card__head"><h3>Create Delivery Run Sheet</h3></div>
            <div class="form-grid">
              <div class="field"><label>Delivery City</label><input name="city" class="input" required value="Chandigarh"></div>
              <div class="field"><label>Zone / Area</label><input name="area" class="input" required value="Industrial Phase II"></div>
              <div class="field"><label>Vehicle</label><select name="vehicleNumber" class="select">${ctx.state.trucks.map((t) => `<option value="${ctx.esc(t.rcNumber)}">${ctx.esc(t.rcNumber)}</option>`).join('')}</select></div>
              <div class="field"><label>Driver</label><select name="driverName" class="select">${L.drivers.map((d) => `<option value="${ctx.esc(d.name)}">${ctx.esc(d.name)}</option>`).join('')}</select></div>
              <div class="field field--full"><label>Attach LR</label><select name="lrNumber" class="select">${L.shipments.map((s) => `<option value="${ctx.esc(s.lrNumber)}">${ctx.esc(s.lrNumber)}</option>`).join('')}</select></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Dispatch DRS</button></div>
          </form>
        </div>`;
    }

    if (tab === 'unloading') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Transit Unloading Book (${L.unloadings.length})</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>Manifest / Inward</th><th>Station Route</th><th>Lorry &amp; Driver</th><th>Freight / Advance</th><th>Net Settlement</th><th>Status</th></tr></thead>
                <tbody>
                  ${L.unloadings.map((u) => `
                    <tr>
                      <td data-label="Manifest"><strong class="mono">${ctx.esc(u.manifestNumber)}</strong><div class="cell-sub">Inward #${u.inwardNumber} · ${u.date}</div></td>
                      <td data-label="Route">${ctx.esc(u.fromStation)} → ${ctx.esc(u.toStation)}<div class="cell-sub">${u.totalBilties} Bilties · ${u.totalWeight} kg</div></td>
                      <td data-label="Vehicle"><strong>${ctx.esc(u.vehicleNumber)}</strong><div class="cell-sub">${ctx.esc(u.driverName)} (${ctx.esc(u.lorryChallan)})</div></td>
                      <td data-label="Freight">${ctx.fmtINR(u.totalFreight)}<div class="cell-sub">Adv ${ctx.fmtINR(u.advancePaid)}</div></td>
                      <td data-label="Settlement"><strong>${ctx.fmtINR(u.settlementAmount)}</strong><div class="cell-sub">Unloading+Hamali ${ctx.fmtINR(u.unloadingCharge + u.hamaliCharge)}</div></td>
                      <td data-label="Status">${statusTag(u.status, ctx)}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-unloading" novalidate>
            <div class="form-card__head"><h3>New Inward Unloading Entry</h3></div>
            <div class="form-grid">
              <div class="field"><label>From Station</label><input name="fromStation" class="input" required value="Ludhiana"></div>
              <div class="field"><label>To Station</label><input name="toStation" class="input" required value="Jaipur"></div>
              <div class="field"><label>Vehicle No.</label><input name="vehicleNumber" class="input mono" required value="PB 10 AB 3520"></div>
              <div class="field"><label>Total Freight (₹)</label><input name="freight" type="number" class="input" value="24000"></div>
              <div class="field"><label>Unloading + Hamali (₹)</label><input name="hamali" type="number" class="input" value="1800"></div>
              <div class="field"><label>Advance Paid (₹)</label><input name="advance" type="number" class="input" value="6000"></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Record &amp; Settle Inward</button></div>
          </form>
        </div>`;
    }

    return `${head}
      <div class="overview-grid">
        <div class="panel">
          <div class="panel__head"><h2>Truck Manifests (${L.manifests.length})</h2></div>
          <div class="table-card table-card--flat">
            <table class="data-table data-table--cards">
              <thead><tr><th>Manifest No.</th><th>Route</th><th>Truck &amp; Driver</th><th>LRs / Weight</th><th>Freight</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${L.manifests.map((m) => `
                  <tr>
                    <td data-label="Manifest"><strong class="mono">${ctx.esc(m.manifestNumber)}</strong><div class="cell-sub">${m.date}</div></td>
                    <td data-label="Route">${ctx.esc(m.origin)} → ${ctx.esc(m.destination)}</td>
                    <td data-label="Truck"><strong>${ctx.esc(m.vehicleNumber)}</strong><div class="cell-sub">${ctx.esc(m.driverName)}</div></td>
                    <td data-label="LRs">${m.totalLrs} LRs · ${m.totalWeight} kg<div class="cell-sub mono">${m.lrNumbers.join(', ')}</div></td>
                    <td data-label="Freight">${ctx.fmtINR(m.totalFreight)}</td>
                    <td data-label="Status">${statusTag(m.status, ctx)}</td>
                    <td class="cell-action" data-label="Action">
                      <div class="btn-row">
                        ${m.status === 'DRAFT' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-mnf-step" data-id="${m.id}" data-status="DISPATCHED">Dispatch</button>` : ''}
                        ${m.status === 'DISPATCHED' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-mnf-step" data-id="${m.id}" data-status="RECEIVED">Receive</button>` : ''}
                        <button type="button" class="btn btn--outline btn--xs" data-action="log-print-raw" data-kind="manifest" data-col="manifests" data-id="${m.id}">Print</button>
                      </div>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <form class="form-card" data-form="log-manifest" novalidate>
          <div class="form-card__head"><h3>Create Line-Haul Manifest</h3></div>
          <div class="form-grid">
            <div class="field"><label>Origin Station</label><input name="origin" class="input" required value="Delhi"></div>
            <div class="field"><label>Destination Station</label><input name="destination" class="input" required value="Jaipur"></div>
            <div class="field"><label>Vehicle</label><select name="vehicleNumber" class="select">${ctx.state.trucks.map((t) => `<option value="${ctx.esc(t.rcNumber)}">${ctx.esc(t.rcNumber)}</option>`).join('')}</select></div>
            <div class="field"><label>Driver</label><select name="driverName" class="select">${L.drivers.map((d) => `<option value="${ctx.esc(d.name)}">${ctx.esc(d.name)}</option>`).join('')}</select></div>
            <div class="field field--full"><label>Include LR</label><select name="lrNumber" class="select">${L.shipments.map((s) => `<option value="${ctx.esc(s.lrNumber)}">${ctx.esc(s.lrNumber)} (${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))})</option>`).join('')}</select></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn btn--primary">Create Manifest</button></div>
        </form>
      </div>`;
  }

  function renderPodPage(user, ctx) {
    const L = ctx.state.logistics;
    const pendingReview = L.shipments.filter((s) => s.pod?.status === 'PENDING').length;
    const approved = L.shipments.filter((s) => s.pod?.status === 'APPROVED').length;
    const notSubmitted = L.shipments.filter((s) => s.pod?.status === 'NOT_SUBMITTED' || s.pod?.status === 'REJECTED').length;
    const list = L.shipments.filter((s) => uiExt.podFilter === 'ALL' || s.pod?.status === uiExt.podFilter);

    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">Proof of Delivery Verification</div>
          <h1>POD &amp; Delivery Closure.</h1>
          <p class="page-desc">Capture signed delivery slips with GPS coordinates, verify uploaded POD photos, and close delivered consignments.</p>
        </div>
      </div>
      <section class="stats-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:16px;">
        <div class="stat-card"><div class="stat-card__top"><span>Awaiting Upload</span>${ctx.icon('clock', 16)}</div><div class="stat-card__value">${notSubmitted}</div><div class="stat-card__sub">Driver upload pending</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>Under Verification</span>${ctx.icon('alert', 16)}</div><div class="stat-card__value">${pendingReview}</div><div class="stat-card__sub">Ready for admin review</div></div>
        <div class="stat-card"><div class="stat-card__top"><span>Approved &amp; Closed</span>${ctx.icon('check', 16)}</div><div class="stat-card__value">${approved}</div><div class="stat-card__sub">Customer POD unlocked</div></div>
      </section>
      <div class="filter-card">
        <div class="filter-chips">${['ALL', 'PENDING', 'NOT_SUBMITTED', 'APPROVED', 'REJECTED'].map((st) => `<button type="button" class="chip${uiExt.podFilter === st ? ' is-active' : ''}" data-action="log-pod-filter" data-val="${st}">${st.replace(/_/g, ' ')}</button>`).join('')}</div>
      </div>
      <div class="table-card">
        <table class="data-table data-table--cards">
          <thead><tr><th>LR / Consignment</th><th>Route &amp; Customer</th><th>Vehicle / Driver</th><th>POD Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${list.map((s) => `
              <tr>
                <td data-label="LR"><strong class="mono">${ctx.esc(s.lrNumber)}</strong><div class="cell-sub">${ctx.esc(s.shipmentNumber)}</div></td>
                <td data-label="Route">${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))}<div class="cell-sub">${ctx.esc(s.customerName)}</div></td>
                <td data-label="Driver">${ctx.esc(s.vehicleNumber || 'Pending')}<div class="cell-sub">${ctx.esc(s.driverName || '—')}</div></td>
                <td data-label="POD Status">${statusTag(s.pod?.status || 'NOT_SUBMITTED', ctx)}${s.pod?.rejectionReason ? `<div class="cell-sub">${ctx.esc(s.pod.rejectionReason)}</div>` : ''}</td>
                <td class="cell-action" data-label="Actions">
                  <div class="btn-row">
                    ${s.pod?.url ? `<button type="button" class="btn btn--outline btn--xs" data-action="log-view-pod" data-id="${s.id}">View POD</button>` : `<button type="button" class="btn btn--outline btn--xs" data-action="log-submit-pod" data-id="${s.id}">Upload Sample POD</button>`}
                    ${user.role === 'admin' && s.pod?.status === 'PENDING' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-review-pod" data-id="${s.id}" data-decision="APPROVED">Approve</button><button type="button" class="btn btn--outline btn--xs" data-action="log-review-pod" data-id="${s.id}" data-decision="REJECTED">Reject</button>` : ''}
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderFleetMasterPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('fleet-master', 'directory');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Fleet &amp; Telemetry Master</div>
          <h1>Fleet Directory, Maintenance &amp; P&amp;L.</h1>
          <p class="page-desc">Manage vehicle profiles, GPS hardware IMEI integrations, service logs, fuel receipts, compliance docs, and vehicle profit margins.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn--outline" data-action="nav" data-route="gps">${ctx.icon('gps', 16)} Live GPS View</button>
          <button type="button" class="btn btn--primary" data-action="nav" data-route="add-truck">${ctx.icon('plus', 16)} Add Vehicle</button>
        </div>
      </div>
      ${subtabsHTML('fleet-master', [
        ['directory', 'Vehicles & GPS', ctx.state.trucks.length],
        ['maintenance', 'Maintenance', L.maintenance.length],
        ['fuel', 'Fuel Logs', L.fuelLogs.length],
        ['docs', 'Fleet Documents', ctx.state.trucks.length],
        ['pnl', 'Vehicle P&L', ctx.state.trucks.length]
      ], tab)}`;

    if (tab === 'maintenance') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Maintenance &amp; Service Log</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>Vehicle</th><th>Service Type</th><th>Date / Odometer</th><th>Cost</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${L.maintenance.map((m) => `
                    <tr>
                      <td data-label="Vehicle"><strong class="mono">${ctx.esc(m.vehicleNumber)}</strong></td>
                      <td data-label="Type"><strong>${ctx.esc(m.serviceType)}</strong><div class="cell-sub">${ctx.esc(m.notes)}</div></td>
                      <td data-label="Date">${m.serviceDate}<div class="cell-sub">${m.odometerKm} km</div></td>
                      <td data-label="Cost"><strong>${ctx.fmtINR(m.cost)}</strong></td>
                      <td data-label="Status">${statusTag(m.status, ctx)}</td>
                      <td class="cell-action" data-label="Action">${m.status === 'PENDING' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-maint-done" data-id="${m.id}">Complete</button>` : 'Logged'}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-maint" novalidate>
            <div class="form-card__head"><h3>Schedule Vehicle Service</h3></div>
            <div class="form-grid">
              <div class="field field--full"><label>Vehicle</label><select name="vehicleNumber" class="select">${ctx.state.trucks.map((t) => `<option value="${ctx.esc(t.rcNumber)}">${ctx.esc(t.rcNumber)} · ${ctx.esc(t.title)}</option>`).join('')}</select></div>
              <div class="field"><label>Service Type</label><select name="serviceType" class="select"><option>Service</option><option>Tyre Change</option><option>Repair</option><option>Body Work</option></select></div>
              <div class="field"><label>Estimated Cost (₹)</label><input name="cost" type="number" class="input" value="8500"></div>
              <div class="field field--full"><label>Work Notes</label><input name="notes" class="input" required placeholder="Oil, filter, brake inspection"></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Save Service Log</button></div>
          </form>
        </div>`;
    }

    if (tab === 'fuel') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Diesel &amp; Fuel Slips (${L.fuelLogs.length})</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>Vehicle &amp; Driver</th><th>Litres / Odo</th><th>Amount</th><th>Station</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${L.fuelLogs.map((f) => `
                    <tr>
                      <td data-label="Vehicle"><strong class="mono">${ctx.esc(f.vehicleNumber)}</strong><div class="cell-sub">${ctx.esc(f.driverName)}</div></td>
                      <td data-label="Litres">${f.liters} L<div class="cell-sub">${f.odometer} km · ₹${Math.round(f.amount / Math.max(1, f.liters))}/L</div></td>
                      <td data-label="Amount"><strong>${ctx.fmtINR(f.amount)}</strong><div class="cell-sub">${ctx.esc(f.paymentMode)}</div></td>
                      <td data-label="Station">${ctx.esc(f.station)}<div class="cell-sub">${f.date}</div></td>
                      <td data-label="Status">${statusTag(f.status, ctx)}</td>
                      <td class="cell-action" data-label="Review">${f.status === 'PENDING' ? `<div class="btn-row"><button type="button" class="btn btn--primary btn--xs" data-action="log-fuel-dec" data-id="${f.id}" data-status="APPROVED">Approve</button><button type="button" class="btn btn--outline btn--xs" data-action="log-fuel-dec" data-id="${f.id}" data-status="REJECTED">Reject</button></div>` : 'Reviewed'}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-fuel" novalidate>
            <div class="form-card__head"><h3>Record Fuel Refill</h3></div>
            <div class="form-grid">
              <div class="field"><label>Vehicle</label><select name="vehicleNumber" class="select">${ctx.state.trucks.map((t) => `<option value="${ctx.esc(t.rcNumber)}">${ctx.esc(t.rcNumber)}</option>`).join('')}</select></div>
              <div class="field"><label>Driver</label><select name="driverName" class="select">${L.drivers.map((d) => `<option value="${ctx.esc(d.name)}">${ctx.esc(d.name)}</option>`).join('')}</select></div>
              <div class="field"><label>Litres</label><input name="liters" type="number" class="input" value="120"></div>
              <div class="field"><label>Total Amount (₹)</label><input name="amount" type="number" class="input" value="10800"></div>
              <div class="field field--full"><label>Pump / Station</label><input name="station" class="input" value="IOCL Highway Pump"></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Submit Fuel Slip</button></div>
          </form>
        </div>`;
    }

    if (tab === 'docs') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Vehicle</th><th>RC No.</th><th>PUC Expiry</th><th>Insurance Expiry</th><th>National Permit</th><th>Fitness</th></tr></thead>
            <tbody>
              ${ctx.state.trucks.map((t) => `
                <tr>
                  <td data-label="Vehicle"><strong>${ctx.esc(t.title)}</strong><div class="cell-sub">${ctx.esc(t.bodyType)}</div></td>
                  <td data-label="RC" class="mono">${ctx.esc(t.rcNumber)}</td>
                  <td data-label="PUC">${ctx.fmtDate(t.pucExpiry)}</td>
                  <td data-label="Insurance">${ctx.fmtDate(t.insuranceExpiry)}</td>
                  <td data-label="Permit">${ctx.fmtDate(t.permitExpiry)}</td>
                  <td data-label="Fitness">${ctx.fmtDate(t.fitnessExpiry)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (tab === 'pnl') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Vehicle</th><th>Freight Earned</th><th>Fuel &amp; Maint</th><th>Net Profit</th><th>Margin</th></tr></thead>
            <tbody>
              ${ctx.state.trucks.map((t, idx) => {
                const earned = L.shipments.filter((s) => s.truckId === t.id).reduce((a, s) => a + Number(s.charges?.totalAmount || 0), 0) || (t.baseFare * 2);
                const fuel = L.fuelLogs.filter((f) => f.vehicleNumber === t.rcNumber && f.status === 'APPROVED').reduce((a, f) => a + f.amount, 0) + 2500 + idx * 900;
                const maint = L.maintenance.filter((m) => m.vehicleNumber === t.rcNumber).reduce((a, m) => a + m.cost, 0);
                const net = earned - fuel - maint;
                const margin = Math.round((net / Math.max(1, earned)) * 100);
                return `
                  <tr>
                    <td data-label="Vehicle"><strong class="mono">${ctx.esc(t.rcNumber)}</strong><div class="cell-sub">${ctx.esc(t.title)}</div></td>
                    <td data-label="Earned"><strong>${ctx.fmtINR(earned)}</strong></td>
                    <td data-label="Costs">${ctx.fmtINR(fuel + maint)}</td>
                    <td data-label="Net P&amp;L"><strong>${ctx.fmtINR(net)}</strong></td>
                    <td data-label="Margin">${ctx.tagHTML(`${margin}%`, { variant: margin >= 50 ? 'solid' : 'pending' })}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    return `${head}
      <div class="table-card">
        <table class="data-table data-table--cards">
          <thead><tr><th>Vehicle</th><th>Plate &amp; Spec</th><th>Corridor</th><th>GPS Hardware / Mode</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${ctx.state.trucks.map((t, idx) => {
              const gpsMode = idx === 2 ? 'TRUCK GPS IMEI (ACTIVE)' : 'AUTO (GPS + MOBILE FALLBACK)';
              return `
                <tr>
                  <td data-label="Vehicle"><strong>${ctx.esc(t.title)}</strong><div class="cell-sub">${ctx.esc(t.bodyType)} · ${t.capacity}T</div></td>
                  <td data-label="Plate" class="mono">${ctx.esc(t.rcNumber)}<div class="cell-sub">${ctx.esc(t.wheels)}</div></td>
                  <td data-label="Corridor">${ctx.esc(ctx.shortCity(t.fromCity))} → ${ctx.esc(ctx.shortCity(t.toCity))}</td>
                  <td data-label="GPS Mode"><strong>${gpsMode}</strong><div class="cell-sub">Speed cap ${L.orgSettings.gps.speedLimitKmph} km/h</div></td>
                  <td data-label="Status">${statusTag(t.status === 'booked' ? 'IN_TRANSIT' : 'AVAILABLE', ctx)}</td>
                  <td class="cell-action" data-label="Track"><button type="button" class="btn btn--outline btn--xs" data-action="log-track-truck" data-id="${t.id}">Track on Map</button></td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderTripsPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('trips', 'sheets');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Trip Accounting &amp; Driver Cash</div>
          <h1>Trip Sheets, Expenses &amp; Settlement.</h1>
          <p class="page-desc">Track trip revenue vs driver advances, tolls, diesel, bhata allowances, and settle trip P&amp;L balances.</p>
        </div>
      </div>
      ${subtabsHTML('trips', [['sheets', 'Trip Sheets & P&L', L.tripSheets.length], ['expenses', 'Trip Expenses', L.tripExpenses.length], ['settlement', 'Trip Settlement', L.tripSheets.length]], tab)}`;

    if (tab === 'expenses') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Trip Expense Slips (${L.tripExpenses.length})</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>Category / LR</th><th>Vehicle / Driver</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${L.tripExpenses.map((e) => `
                    <tr>
                      <td data-label="Category"><strong>${ctx.esc(e.category)}</strong><div class="cell-sub">LR #${ctx.esc(e.lrNumber)} · ${e.date}</div></td>
                      <td data-label="Driver">${ctx.esc(e.vehicleNumber)}<div class="cell-sub">${ctx.esc(e.driverName)}</div></td>
                      <td data-label="Amount"><strong>${ctx.fmtINR(e.amount)}</strong><div class="cell-sub">${ctx.esc(e.description)}</div></td>
                      <td data-label="Status">${statusTag(e.status, ctx)}</td>
                      <td class="cell-action" data-label="Decision">${e.status === 'PENDING' ? `<div class="btn-row"><button type="button" class="btn btn--primary btn--xs" data-action="log-exp-dec" data-id="${e.id}" data-status="APPROVED">Approve</button><button type="button" class="btn btn--outline btn--xs" data-action="log-exp-dec" data-id="${e.id}" data-status="REJECTED">Reject</button></div>` : 'Done'}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-expense" novalidate>
            <div class="form-card__head"><h3>Add Trip Expense</h3></div>
            <div class="form-grid">
              <div class="field"><label>Trip Sheet</label><select name="tripId" class="select">${L.tripSheets.map((ts) => `<option value="${ts.id}">${ctx.esc(ts.tripNumber)} (${ctx.esc(ts.vehicleNumber)})</option>`).join('')}</select></div>
              <div class="field"><label>Category</label><select name="category" class="select">${L.masterData.expenseTypes.map((c) => `<option>${ctx.esc(c)}</option>`).join('')}</select></div>
              <div class="field"><label>Amount (₹)</label><input name="amount" type="number" class="input" required value="950"></div>
              <div class="field"><label>Location</label><input name="location" class="input" value="Highway Toll / Hub"></div>
              <div class="field field--full"><label>Description</label><input name="description" class="input" value="Trip expense voucher"></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Submit Expense</button></div>
          </form>
        </div>`;
    }

    if (tab === 'settlement') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Trip / LR</th><th>Driver &amp; Truck</th><th>Advance Given</th><th>Approved Expenses</th><th>Net Balance</th><th>Settlement</th><th>Action</th></tr></thead>
            <tbody>
              ${L.tripSheets.map((ts) => {
                const net = ts.driverAdvance - ts.approvedExpenses;
                return `
                  <tr>
                    <td data-label="Trip"><strong class="mono">${ctx.esc(ts.tripNumber)}</strong><div class="cell-sub">LR #${ctx.esc(ts.lrNumber)} · ${ctx.esc(ts.origin)} → ${ctx.esc(ts.destination)}</div></td>
                    <td data-label="Driver">${ctx.esc(ts.driverName)}<div class="cell-sub mono">${ctx.esc(ts.vehicleNumber)}</div></td>
                    <td data-label="Advance">${ctx.fmtINR(ts.driverAdvance)}</td>
                    <td data-label="Approved">${ctx.fmtINR(ts.approvedExpenses)}</td>
                    <td data-label="Net"><strong>${ctx.fmtINR(Math.abs(net))}</strong><div class="cell-sub">${net >= 0 ? 'Driver returns' : 'Pay to driver'}</div></td>
                    <td data-label="Status">${statusTag(ts.settlementStatus, ctx)}</td>
                    <td class="cell-action" data-label="Settle">${ts.settlementStatus === 'PENDING' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-settle-trip" data-id="${ts.id}">Settle Trip</button>` : 'Settled'}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    return `${head}
      <div class="table-card">
        <table class="data-table data-table--cards">
          <thead><tr><th>Trip Sheet</th><th>Route &amp; Odometer</th><th>Truck &amp; Driver</th><th>Freight Revenue</th><th>Costs (Exp + Sal)</th><th>Net Profit</th><th>Status</th></tr></thead>
          <tbody>
            ${L.tripSheets.map((ts) => {
              const cost = ts.approvedExpenses + ts.driverSalary;
              const profit = ts.revenue - cost;
              return `
                <tr>
                  <td data-label="Trip"><strong class="mono">${ctx.esc(ts.tripNumber)}</strong><div class="cell-sub">${ts.startDate} → ${ts.endDate}</div></td>
                  <td data-label="Route">${ctx.esc(ts.origin)} → ${ctx.esc(ts.destination)}<div class="cell-sub">${ts.endOdo - ts.startOdo} km</div></td>
                  <td data-label="Driver">${ctx.esc(ts.driverName)}<div class="cell-sub mono">${ctx.esc(ts.vehicleNumber)}</div></td>
                  <td data-label="Revenue"><strong>${ctx.fmtINR(ts.revenue)}</strong></td>
                  <td data-label="Costs">${ctx.fmtINR(cost)}</td>
                  <td data-label="Net Profit"><strong>${ctx.fmtINR(profit)}</strong></td>
                  <td data-label="Status">${statusTag(ts.status, ctx)}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderVendorsPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('vendors', 'transporters');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Hired / Market Fleet</div>
          <h1>Vendor &amp; Hired Truck Management.</h1>
          <p class="page-desc">Manage market transport vendors, hired vehicles with RC/Aadhaar docs, agreed freight trips, and payout vouchers.</p>
        </div>
      </div>
      ${subtabsHTML('vendors', [
        ['transporters', 'Market Transporters', L.vendors.length],
        ['vehicles', 'Hired Vehicles', L.hiredVehicles.length],
        ['trips', 'Hired Trips', L.hiredTrips.length],
        ['payments', 'Vendor Payments', L.hiredPayments.length]
      ], tab)}`;

    if (tab === 'vehicles') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Vehicle No.</th><th>Owner / Transporter</th><th>Type &amp; Capacity</th><th>Driver</th><th>Docs &amp; Verification</th></tr></thead>
            <tbody>
              ${L.hiredVehicles.map((hv) => {
                const v = L.vendors.find((x) => x.id === hv.vendorId);
                return `
                  <tr>
                    <td data-label="Vehicle"><strong class="mono">${ctx.esc(hv.vehicleNumber)}</strong></td>
                    <td data-label="Vendor"><strong>${ctx.esc(v?.name || hv.ownerName)}</strong><div class="cell-sub">${ctx.esc(hv.ownerPhone)}</div></td>
                    <td data-label="Spec">${ctx.esc(hv.truckType)} · ${hv.capacity}T</td>
                    <td data-label="Driver">${ctx.esc(hv.driverName)}<div class="cell-sub">${ctx.esc(hv.driverPhone)}</div></td>
                    <td class="cell-action" data-label="Docs"><div class="btn-row"><button type="button" class="btn btn--outline btn--xs" data-action="log-hv-doc" data-id="${hv.id}" data-doc="RC">RC Doc</button><button type="button" class="btn btn--outline btn--xs" data-action="log-hv-doc" data-id="${hv.id}" data-doc="Aadhaar">Aadhaar</button></div></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (tab === 'trips') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>LR / Date</th><th>Vehicle &amp; Vendor</th><th>Route</th><th>Agreed Freight</th><th>Advance + Diesel</th><th>Balance Due</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${L.hiredTrips.map((ht) => {
                const hv = L.hiredVehicles.find((x) => x.id === ht.hiredVehicleId);
                return `
                  <tr>
                    <td data-label="LR"><strong class="mono">${ctx.esc(ht.lrNumber)}</strong><div class="cell-sub">${ht.date}</div></td>
                    <td data-label="Vehicle">${ctx.esc(hv?.vehicleNumber || 'Hired Truck')}</td>
                    <td data-label="Route">${ctx.esc(ht.fromCity)} → ${ctx.esc(ht.toCity)}</td>
                    <td data-label="Freight">${ctx.fmtINR(ht.agreedFreight)}</td>
                    <td data-label="Advance">${ctx.fmtINR(ht.advancePaid + ht.dieselExpense)}</td>
                    <td data-label="Due"><strong>${ctx.fmtINR(ht.balanceDue)}</strong></td>
                    <td data-label="Status">${statusTag(ht.paymentStatus, ctx)}</td>
                    <td class="cell-action" data-label="Action">${ht.balanceDue > 0 ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-pay-vendor" data-id="${ht.id}">Pay Balance</button>` : 'Chukta'}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (tab === 'payments') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Date</th><th>Vendor</th><th>Mode &amp; Ref</th><th>Amount Paid</th><th>Notes</th></tr></thead>
            <tbody>
              ${L.hiredPayments.map((hp) => {
                const v = L.vendors.find((x) => x.id === hp.vendorId);
                return `
                  <tr>
                    <td data-label="Date">${hp.date}</td>
                    <td data-label="Vendor"><strong>${ctx.esc(v?.name || 'Market Vendor')}</strong></td>
                    <td data-label="Reference">${ctx.esc(hp.mode)}<div class="cell-sub mono">${ctx.esc(hp.reference)}</div></td>
                    <td data-label="Amount"><strong>${ctx.fmtINR(hp.amount)}</strong></td>
                    <td data-label="Notes">${ctx.esc(hp.notes)}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    return `${head}
      <div class="overview-grid">
        <div class="panel">
          <div class="panel__head"><h2>Market Transporters &amp; Registered Fleet Owners</h2></div>
          <div class="table-card table-card--flat">
            <table class="data-table data-table--cards">
              <thead><tr><th>Transporter</th><th>City &amp; GSTIN</th><th>Balance Due</th><th>Status</th></tr></thead>
              <tbody>
                ${L.vendors.map((v) => {
                  const due = L.hiredTrips.filter((t) => t.vendorId === v.id).reduce((a, t) => a + t.balanceDue, 0);
                  return `
                    <tr>
                      <td data-label="Transporter"><strong>${ctx.esc(v.name)}</strong><div class="cell-sub">${ctx.esc(v.contactPerson)} · ${ctx.esc(v.phone)}</div></td>
                      <td data-label="City">${ctx.esc(v.city)}<div class="cell-sub mono">${ctx.esc(v.gstin)}</div></td>
                      <td data-label="Balance"><strong>${ctx.fmtINR(due)}</strong></td>
                      <td data-label="Status">${statusTag(v.status, ctx)}</td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <form class="form-card" data-form="log-vendor" novalidate>
          <div class="form-card__head"><h3>Add Market Transporter</h3></div>
          <div class="form-grid">
            <div class="field field--full"><label>Company / Vendor Name</label><input name="name" class="input" required placeholder="e.g. Bharat Road Carriers"></div>
            <div class="field"><label>Contact Person</label><input name="contact" class="input" required></div>
            <div class="field"><label>Mobile</label><input name="phone" class="input" required maxlength="10"></div>
            <div class="field"><label>City</label><input name="city" class="input" value="Jaipur, Rajasthan"></div>
            <div class="field"><label>GSTIN</label><input name="gstin" class="input mono" placeholder="08AAAB..."></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn btn--primary">Save Vendor</button></div>
        </form>
      </div>`;
  }

  function renderDriversPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('drivers', 'master');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Workforce, Attendance &amp; Payroll</div>
          <h1>Drivers Master, Payroll &amp; Loaders.</h1>
          <p class="page-desc">Manage drivers with portal login &amp; mobile GPS consent, daily attendance sheets, monthly salary payouts, and loading staff incentives.</p>
        </div>
      </div>
      ${subtabsHTML('drivers', [
        ['master', 'Drivers Master', L.drivers.length],
        ['attendance', 'Daily Attendance'],
        ['salaries', 'Driver Salaries', L.driverSalaries.length],
        ['staff', 'Loading Staff', L.loadingStaff.length]
      ], tab)}`;

    if (tab === 'attendance') {
      const fleetDrivers = L.drivers.filter((d) => d.driverType === 'FLEET');
      return `${head}
        <div class="panel">
          <div class="panel__head">
            <div><h2>Daily Attendance Sheet (${L.orgSettings.nextLrSeq ? 'Today' : ''})</h2><span class="muted">Click status pill to toggle driver attendance</span></div>
            <button type="button" class="btn btn--primary btn--sm" data-action="log-att-all">Mark All Present</button>
          </div>
          <div class="table-card table-card--flat">
            <table class="data-table data-table--cards">
              <thead><tr><th>Driver</th><th>License</th><th>Pay Basis</th><th>Status</th><th>Mark Today</th></tr></thead>
              <tbody>
                ${fleetDrivers.map((d) => {
                  const st = L.dailyAttendance[d.id] || 'UNMARKED';
                  return `
                    <tr>
                      <td data-label="Driver"><strong>${ctx.esc(d.name)}</strong><div class="cell-sub">${ctx.esc(d.mobile)}</div></td>
                      <td data-label="License" class="mono">${ctx.esc(d.licenseNumber)}</td>
                      <td data-label="Pay">${ctx.esc(d.payType)} · ${ctx.fmtINR(d.baseSalary)}</td>
                      <td data-label="Status">${statusTag(st, ctx)}</td>
                      <td class="cell-action" data-label="Mark">
                        <div class="btn-row">
                          ${['PRESENT', 'HALF_DAY', 'LEAVE', 'ABSENT'].map((opt) => `<button type="button" class="btn btn--xs ${st === opt ? 'btn--primary' : 'btn--outline'}" data-action="log-att-set" data-id="${d.id}" data-status="${opt}">${opt.replace('_', ' ')}</button>`).join('')}
                        </div>
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (tab === 'salaries') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Driver &amp; Period</th><th>Present / Trips</th><th>Earnings</th><th>Adv / Ded</th><th>Net Salary</th><th>Paid</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${L.driverSalaries.map((sal) => {
                const drv = L.drivers.find((d) => d.id === sal.driverId);
                return `
                  <tr>
                    <td data-label="Driver"><strong>${ctx.esc(drv?.name || 'Driver')}</strong><div class="cell-sub">${sal.month} ${sal.year}</div></td>
                    <td data-label="Days">${sal.presentDays}/${sal.workingDays} days · ${sal.tripsCount} trips</td>
                    <td data-label="Earnings">${ctx.fmtINR(sal.baseSalary + sal.tripAllowance)}</td>
                    <td data-label="Deductions">${ctx.fmtINR(sal.advances + sal.deductions)}</td>
                    <td data-label="Net"><strong>${ctx.fmtINR(sal.netSalary)}</strong></td>
                    <td data-label="Paid">${ctx.fmtINR(sal.paidAmount)}</td>
                    <td data-label="Status">${statusTag(sal.status, ctx)}</td>
                    <td class="cell-action" data-label="Action">${sal.status !== 'PAID' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-pay-salary" data-id="${sal.id}">Pay Full</button>` : 'Paid'}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (tab === 'staff') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Emp Code</th><th>Name &amp; Designation</th><th>Branch</th><th>Monthly Salary</th><th>Incentive Rate</th><th>Loads / Earned</th><th>Status</th></tr></thead>
            <tbody>
              ${L.loadingStaff.map((s) => `
                <tr>
                  <td data-label="Code" class="mono">${ctx.esc(s.empCode)}</td>
                  <td data-label="Name"><strong>${ctx.esc(s.name)}</strong><div class="cell-sub">${ctx.esc(s.designation)} · ${ctx.esc(s.mobile)}</div></td>
                  <td data-label="Branch">${ctx.esc(s.branch)}</td>
                  <td data-label="Salary">${ctx.fmtINR(s.salaryAmount)}</td>
                  <td data-label="Rate">₹${s.incentiveRate} / ${s.incentiveUnit.replace('PER_', '')}</td>
                  <td data-label="Incentive">${s.loadsCount} loads · <strong>${ctx.fmtINR(s.earnedIncentive)}</strong></td>
                  <td data-label="Status">${statusTag(s.status, ctx)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    return `${head}
      <div class="overview-grid">
        <div class="panel">
          <div class="panel__head"><h2>Drivers Master (${L.drivers.length})</h2></div>
          <div class="table-card table-card--flat">
            <table class="data-table data-table--cards">
              <thead><tr><th>Driver</th><th>License &amp; Expiry</th><th>Mobile GPS</th><th>Pay Model</th><th>Status</th></tr></thead>
              <tbody>
                ${L.drivers.map((d) => `
                  <tr>
                    <td data-label="Driver"><strong>${ctx.esc(d.name)}</strong><div class="cell-sub">${ctx.esc(d.mobile)} · ${d.driverType}</div></td>
                    <td data-label="License" class="mono">${ctx.esc(d.licenseNumber)}<div class="cell-sub">Exp ${d.licenseExpiry}</div></td>
                    <td data-label="GPS"><button type="button" class="btn btn--xs ${d.mobileGpsAllowed ? 'btn--primary' : 'btn--outline'}" data-action="log-drv-gps" data-id="${d.id}">${d.mobileGpsAllowed ? 'GPS Consent ON' : 'GPS OFF'}</button></td>
                    <td data-label="Pay">${ctx.esc(d.payType)}<div class="cell-sub">${ctx.fmtINR(d.baseSalary || d.perTripRate)}</div></td>
                    <td data-label="Status">${statusTag(d.status, ctx)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <form class="form-card" data-form="log-driver" novalidate>
          <div class="form-card__head"><h3>Register New Driver</h3></div>
          <div class="form-grid">
            <div class="field"><label>Driver Name</label><input name="name" class="input" required placeholder="Full name"></div>
            <div class="field"><label>Mobile</label><input name="mobile" class="input" required maxlength="10" placeholder="98..."></div>
            <div class="field"><label>License No.</label><input name="license" class="input mono" required placeholder="RJ14 2020..."></div>
            <div class="field"><label>Pay Type</label><select name="payType" class="select"><option value="MONTHLY">Monthly Salary</option><option value="PER_TRIP">Per Trip Rate</option></select></div>
            <div class="field"><label>Salary / Rate (₹)</label><input name="rate" type="number" class="input" value="22000"></div>
            <div class="field"><label>Driver Type</label><select name="driverType" class="select"><option value="FLEET">Fleet</option><option value="HIRED">Hired</option></select></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn btn--primary">Register Driver</button></div>
        </form>
      </div>`;
  }

  function renderBillingPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('billing', 'invoices');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">GST Invoicing, TBB &amp; Collections</div>
          <h1>Billing, Invoices &amp; Freight Summary.</h1>
          <p class="page-desc">Generate Single &amp; Monthly Consolidated GST Invoices, manage TBB &amp; Agent bills, record customer receipts, and print Cash Memos.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn--outline" data-action="log-export" data-kind="invoices">${ctx.icon('fileText', 16)} Export CSV</button>
        </div>
      </div>
      ${subtabsHTML('billing', [
        ['invoices', 'LR Invoices & Freight Bills', L.invoices.length],
        ['tbb', 'TBB Bills', L.shipments.filter((s) => s.paymentMode === 'TBB').length],
        ['payments', 'Customer Collections', L.payments.length],
        ['summary', 'Freight Summary & Cash Memo', L.shipments.length]
      ], tab)}`;

    if (tab === 'tbb') {
      const tbbs = L.shipments.filter((s) => s.paymentMode === 'TBB');
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>LR / Bilty</th><th>TBB Party</th><th>Route</th><th>Taxable + GST</th><th>P/F Dues</th><th>Balance</th><th>Print</th></tr></thead>
            <tbody>
              ${tbbs.map((s) => `
                <tr>
                  <td data-label="LR"><strong class="mono">${ctx.esc(s.lrNumber)}</strong><div class="cell-sub">${s.bookingDate}</div></td>
                  <td data-label="Party"><strong>${ctx.esc(s.customerName)}</strong></td>
                  <td data-label="Route">${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))}</td>
                  <td data-label="Amount"><strong>${ctx.fmtINR(s.charges.totalAmount)}</strong></td>
                  <td data-label="PF">${ctx.fmtINR(s.charges.pfToPay)}</td>
                  <td data-label="Balance"><strong>${ctx.fmtINR(s.charges.balanceAmount)}</strong></td>
                  <td class="cell-action" data-label="LR"><button type="button" class="btn btn--outline btn--xs" data-action="log-print" data-kind="lr" data-id="${s.id}">Print LR</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (tab === 'payments') {
      return `${head}
        <div class="overview-grid">
          <div class="panel">
            <div class="panel__head"><h2>Payment Receipts (${L.payments.length})</h2></div>
            <div class="table-card table-card--flat">
              <table class="data-table data-table--cards">
                <thead><tr><th>Date &amp; Invoice</th><th>Customer</th><th>Method &amp; Ref</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  ${L.payments.map((p) => `
                    <tr>
                      <td data-label="Invoice"><strong class="mono">${ctx.esc(p.invoiceNumber)}</strong><div class="cell-sub">${p.date}</div></td>
                      <td data-label="Customer">${ctx.esc(p.customerName)}</td>
                      <td data-label="Method">${ctx.esc(p.method)}<div class="cell-sub mono">${ctx.esc(p.reference)}</div></td>
                      <td data-label="Amount"><strong>${ctx.fmtINR(p.amount)}</strong></td>
                      <td data-label="Status">${statusTag(p.status, ctx)}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <form class="form-card" data-form="log-payment" novalidate>
            <div class="form-card__head"><h3>Record Customer Receipt</h3></div>
            <div class="form-grid">
              <div class="field field--full"><label>Invoice</label><select name="invoiceId" class="select">${L.invoices.filter((i) => i.balanceAmount > 0).map((i) => `<option value="${i.id}">${ctx.esc(i.invoiceNumber)} · ${ctx.esc(i.customerName)} (Due ${ctx.fmtINR(i.balanceAmount)})</option>`).join('') || '<option value="">All invoices paid</option>'}</select></div>
              <div class="field"><label>Amount (₹)</label><input name="amount" type="number" class="input" required value="5000"></div>
              <div class="field"><label>Method</label><select name="method" class="select"><option>UPI</option><option>BANK_TRANSFER</option><option>CASH</option><option>EASEBUZZ</option><option>CHEQUE</option></select></div>
              <div class="field field--full"><label>Reference / UTR</label><input name="reference" class="input mono" value="UPI-20270101"></div>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn--primary">Record Payment</button></div>
          </form>
        </div>`;
    }

    if (tab === 'summary') {
      return `${head}
        <div class="panel" style="margin-bottom:16px;">
          <div class="panel__head"><h2>Mode-wise Freight Summary</h2></div>
          <div class="table-card table-card--flat">
            <table class="data-table data-table--cards">
              <thead><tr><th>LR / Date</th><th>Vehicle</th><th>Route</th><th>Weight</th><th>To Pay</th><th>Paid</th><th>TBB</th><th>Net Total</th></tr></thead>
              <tbody>
                ${L.shipments.map((s) => `
                  <tr>
                    <td data-label="LR"><strong class="mono">${ctx.esc(s.lrNumber)}</strong><div class="cell-sub">${s.bookingDate}</div></td>
                    <td data-label="Vehicle" class="mono">${ctx.esc(s.vehicleNumber || '—')}</td>
                    <td data-label="Route">${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))}</td>
                    <td data-label="Weight">${s.weight} kg</td>
                    <td data-label="To Pay">${s.paymentMode === 'TO_PAY' ? ctx.fmtINR(s.charges.totalAmount) : '—'}</td>
                    <td data-label="Paid">${s.paymentMode === 'PAID' ? ctx.fmtINR(s.charges.totalAmount) : '—'}</td>
                    <td data-label="TBB">${s.paymentMode === 'TBB' ? ctx.fmtINR(s.charges.totalAmount) : '—'}</td>
                    <td data-label="Total"><strong>${ctx.fmtINR(s.charges.totalAmount)}</strong></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="panel">
          <div class="panel__head"><h2>Cash Memo Register (${L.cashMemos.length})</h2></div>
          <div class="table-card table-card--flat">
            <table class="data-table data-table--cards">
              <thead><tr><th>Memo No.</th><th>Date / LR</th><th>Party &amp; Route</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                ${L.cashMemos.map((cm) => `<tr><td class="mono"><strong>${ctx.esc(cm.memoNumber)}</strong></td><td>${cm.date} · LR #${ctx.esc(cm.lrNumber)}</td><td>${ctx.esc(cm.partyName)} (${ctx.esc(cm.route)})</td><td><strong>${ctx.fmtINR(cm.amount)}</strong></td><td>${statusTag(cm.status, ctx)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    return `${head}
      <div class="table-card">
        <table class="data-table data-table--cards">
          <thead><tr><th>Invoice No.</th><th>Customer &amp; LR</th><th>Taxable + GST</th><th>Total Invoice</th><th>Paid / Due</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${L.invoices.map((inv) => `
              <tr>
                <td data-label="Invoice"><strong class="mono">${ctx.esc(inv.invoiceNumber)}</strong><div class="cell-sub">${ctx.esc(inv.invoiceType)} · ${inv.invoiceDate}</div></td>
                <td data-label="Customer"><strong>${ctx.esc(inv.customerName)}</strong><div class="cell-sub mono">LR #${ctx.esc(inv.lrNumber)}</div></td>
                <td data-label="Tax">${ctx.fmtINR(inv.taxableAmount)}<div class="cell-sub">+ ${ctx.fmtINR(inv.taxAmount)} (${inv.gstType})</div></td>
                <td data-label="Total"><strong>${ctx.fmtINR(inv.totalAmount)}</strong></td>
                <td data-label="Balance">Paid ${ctx.fmtINR(inv.paidAmount)}<div class="cell-sub"><strong>Due ${ctx.fmtINR(inv.balanceAmount)}</strong></div></td>
                <td data-label="Status">${statusTag(inv.status, ctx)}</td>
                <td class="cell-action" data-label="Actions">
                  <div class="btn-row">
                    <button type="button" class="btn btn--outline btn--xs" data-action="log-print-raw" data-kind="invoice" data-col="invoices" data-id="${inv.id}">Print Invoice</button>
                    ${inv.status !== 'PAID' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-inv-paid" data-id="${inv.id}">Mark Paid</button>` : ''}
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderLedgerPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('ledger', 'party');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Party Khata &amp; Vendor Accounts</div>
          <h1>Ledger Master &amp; Outstanding Aging.</h1>
          <p class="page-desc">Track customer freight debits vs collections and market transporter credits vs vendor payments.</p>
        </div>
        <div class="page-actions"><button type="button" class="btn btn--outline" data-action="log-export" data-kind="ledger">${ctx.icon('fileText', 16)} Export Ledger CSV</button></div>
      </div>
      ${subtabsHTML('ledger', [['party', 'Customer / Party Ledger', ctx.customers().length], ['transporter', 'Transporter Ledger', L.vendors.length], ['aging', 'Accounts & Outstanding']], tab)}`;

    if (tab === 'transporter') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Transporter</th><th>City / Phone</th><th>Trips</th><th>Freight Credit</th><th>Paid Debit</th><th>Net Balance</th></tr></thead>
            <tbody>
              ${L.vendors.map((v) => {
                const trips = L.hiredTrips.filter((t) => t.vendorId === v.id);
                const cr = trips.reduce((a, t) => a + t.agreedFreight, 0);
                const dr = trips.reduce((a, t) => a + (t.agreedFreight - t.balanceDue), 0);
                return `
                  <tr>
                    <td data-label="Transporter"><strong>${ctx.esc(v.name)}</strong><div class="cell-sub">${ctx.esc(v.contactPerson)}</div></td>
                    <td data-label="City">${ctx.esc(v.city)}<div class="cell-sub">${ctx.esc(v.phone)}</div></td>
                    <td data-label="Trips">${trips.length}</td>
                    <td data-label="Credit">${ctx.fmtINR(cr)}</td>
                    <td data-label="Debit">${ctx.fmtINR(dr)}</td>
                    <td data-label="Balance"><strong>${ctx.fmtINR(cr - dr)}</strong></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    return `${head}
      <div class="table-card">
        <table class="data-table data-table--cards">
          <thead><tr><th>Customer / Party</th><th>City / KYC</th><th>Invoices</th><th>Total Billed (Dr)</th><th>Collected (Cr)</th><th>Outstanding Due</th></tr></thead>
          <tbody>
            ${ctx.customers().map((c) => {
              const invs = L.invoices.filter((i) => i.customerId === c.id);
              const billed = invs.reduce((a, i) => a + i.totalAmount, 0);
              const paid = invs.reduce((a, i) => a + i.paidAmount, 0);
              return `
                <tr>
                  <td data-label="Party"><strong>${ctx.esc(c.name)}</strong><div class="cell-sub">${ctx.esc(c.phone)}</div></td>
                  <td data-label="City">${ctx.esc(c.city || 'India')} · ${ctx.esc(c.kycStatus)}</td>
                  <td data-label="Invoices">${invs.length}</td>
                  <td data-label="Billed">${ctx.fmtINR(billed)}</td>
                  <td data-label="Collected">${ctx.fmtINR(paid)}</td>
                  <td data-label="Due"><strong>${ctx.fmtINR(billed - paid)}</strong></td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderReportsPage(user, ctx) {
    const L = ctx.state.logistics;
    const reports = [
      ['shipments', 'Daily Shipment / Bilty Report', `${L.shipments.length} consignments across Indian corridors`],
      ['trips', 'Daily Trip & P&L Report', `${L.tripSheets.length} trip sheets with revenue & expenses`],
      ['expenses', 'Trip Expense Register', `${L.tripExpenses.length} fuel, toll & bhata claims`],
      ['billing', 'Billing & Collections Summary', `${L.invoices.length} invoices · ${L.payments.length} receipts`]
    ];
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">Operational &amp; Finance Analytics</div>
          <h1>Reports &amp; CSV / Print Hub.</h1>
          <p class="page-desc">Generate operational, driver activity, trip profit, and GST billing summaries with instant CSV download.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn--primary" data-action="log-export" data-kind="${uiExt.reportTab}">${ctx.icon('fileText', 16)} Export Active CSV</button>
        </div>
      </div>
      <div class="feature-grid" style="margin-bottom:18px;">
        ${reports.map(([id, title, sub]) => `
          <button type="button" class="feature-card${uiExt.reportTab === id ? ' is-selected' : ''}" data-action="log-report-pick" data-val="${id}">
            <strong>${title}</strong><span>${sub}</span>
          </button>`).join('')}
      </div>
      <div class="panel">
        <div class="panel__head"><h2>Executive Summary (${uiExt.reportTab.toUpperCase()})</h2></div>
        <div class="detail-specs">
          <div><small>Total Bilties</small><strong>${L.shipments.length}</strong></div>
          <div><small>Total Freight Tonnage</small><strong>${Math.round(L.shipments.reduce((a, s) => a + s.weight, 0) / 1000)} T</strong></div>
          <div><small>Total Invoiced</small><strong>${ctx.fmtINR(L.invoices.reduce((a, i) => a + i.totalAmount, 0))}</strong></div>
          <div><small>Trip Net P&amp;L</small><strong>${ctx.fmtINR(L.tripSheets.reduce((a, t) => a + (t.revenue - t.approvedExpenses - t.driverSalary), 0))}</strong></div>
        </div>
      </div>`;
  }

  function renderMasterDataPage(user, ctx) {
    const L = ctx.state.logistics;
    const tab = tabOf('master-data', 'kyc');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Directory, KYC &amp; Document Templates</div>
          <h1>Master Data &amp; Customer KYC.</h1>
          <p class="page-desc">Review customer Aadhaar KYC submissions, manage saved Consignor/Consignee parties, stations, cargo types, and Bilty print templates.</p>
        </div>
      </div>
      ${subtabsHTML('master-data', [
        ['kyc', 'KYC Approvals', ctx.pendingKycCount()],
        ['parties', 'Consignor / Consignee', L.masterData.savedParties.length],
        ['stations', 'Stations / Cities', L.masterData.stations.length],
        ['templates', 'Bilty Templates']
      ], tab)}`;

    if (tab === 'kyc') {
      return `${head}${ctx.adminVerificationBody ? ctx.adminVerificationBody(user) : ''}`;
    }

    if (tab === 'stations') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>Code</th><th>Station / Yard Name</th><th>City / State</th><th>Type</th><th>Booking / Delivery</th></tr></thead>
            <tbody>
              ${L.masterData.stations.map((st) => `
                <tr>
                  <td class="mono"><strong>${ctx.esc(st.code)}</strong></td>
                  <td><strong>${ctx.esc(st.name)}</strong></td>
                  <td>${ctx.esc(st.city)}, ${ctx.esc(st.state)}</td>
                  <td>${ctx.esc(st.stationType.replace(/_/g, ' '))}</td>
                  <td>${st.bookingAllowed ? 'Book ✓' : 'No Book'} · ${st.deliveryAllowed ? 'Del ✓' : 'No Del'}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (tab === 'templates') {
      const designs = ['Standard Monochrome', 'Classic Boxed', 'Compact Monochrome', 'Traditional Grid'];
      return `${head}
        <div class="panel">
          <div class="panel__head"><h2>Active LR / Bilty Template</h2><span class="mono">${ctx.esc(L.masterData.activeLrTemplate)}</span></div>
          <div class="feature-grid">
            ${designs.map((d) => `<button type="button" class="feature-card${L.masterData.activeLrTemplate === d ? ' is-selected' : ''}" data-action="log-tpl-pick" data-val="${ctx.esc(d)}"><strong>${d}</strong><span>${L.masterData.activeLrTemplate === d ? 'Selected Active Template' : 'Click to activate'}</span></button>`).join('')}
          </div>
          <div style="margin-top:16px;" class="btn-row">
            ${L.shipments[0] ? `<button type="button" class="btn btn--primary" data-action="log-print" data-kind="lr" data-id="${L.shipments[0].id}">Preview Live LR Template</button>` : ''}
            ${L.invoices[0] ? `<button type="button" class="btn btn--outline" data-action="log-print-raw" data-kind="invoice" data-col="invoices" data-id="${L.invoices[0].id}">Preview Invoice Template</button>` : ''}
          </div>
        </div>`;
    }

    return `${head}
      <div class="table-card">
        <table class="data-table data-table--cards">
          <thead><tr><th>Party / Company</th><th>Role</th><th>Contact &amp; Mobile</th><th>City</th><th>GSTIN</th></tr></thead>
          <tbody>
            ${L.masterData.savedParties.map((p) => `
              <tr>
                <td><strong>${ctx.esc(p.name)}</strong></td>
                <td>${ctx.esc(p.type)}</td>
                <td>${ctx.esc(p.contact)}<div class="cell-sub">${ctx.esc(p.mobile)}</div></td>
                <td>${ctx.esc(p.city)}, ${ctx.esc(p.state)}</td>
                <td class="mono">${ctx.esc(p.gstin)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderNotificationsPage(user, ctx) {
    const list = ctx.notificationsFor(user.id);
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">System Events &amp; Auto-Alerts</div>
          <h1>Notifications Feed (${list.length}).</h1>
          <p class="page-desc">Shipment creation, assignment releases, overdue EDD auto-extensions, POD submissions, and rental bids.</p>
        </div>
        <div class="page-actions"><button type="button" class="btn btn--outline" data-action="mark-all-read">Mark all read</button></div>
      </div>
      <div class="panel">
        <div class="notif-list">
          ${list.map((n) => `
            <button type="button" class="notif-item${n.read ? '' : ' is-unread'}" data-action="notif-go" data-route="${ctx.esc(n.link || 'overview')}">
              <div class="notif-item__dot"></div>
              <div class="notif-item__body"><strong>${ctx.esc(n.title)}</strong><p>${ctx.esc(n.body)}</p><time>${ctx.relTime(n.createdAt)}</time></div>
            </button>`).join('') || '<div class="empty-state"><h3>All caught up</h3></div>'}
        </div>
      </div>`;
  }

  function renderSupportPage(user, ctx) {
    const L = ctx.state.logistics;
    const active = L.supportTickets.find((t) => t.id === uiExt.activeTicketId) || L.supportTickets[0];
    if (active) uiExt.activeTicketId = active.id;

    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">Helpdesk &amp; Ops Support</div>
          <h1>Support Tickets (${L.supportTickets.length}).</h1>
          <p class="page-desc">Raise fleet GPS, billing, or consignment support tickets and track discussions.</p>
        </div>
      </div>
      <div class="overview-grid">
        <div class="panel">
          <div class="panel__head"><h2>Tickets</h2></div>
          <div class="gps-list">
            ${L.supportTickets.map((t) => `
              <button type="button" class="gps-item${active?.id === t.id ? ' is-active' : ''}" data-action="log-tkt-pick" data-id="${t.id}">
                <div class="gps-item__top"><span class="gps-item__plate">${ctx.esc(t.ticketNumber)}</span><span class="gps-item__pct">${ctx.esc(t.status)}</span></div>
                <div class="gps-item__title">${ctx.esc(t.subject)}</div>
                <div class="gps-item__meta"><span>${ctx.esc(t.category)}</span><span>${ctx.esc(t.priority)}</span></div>
              </button>`).join('')}
          </div>
          ${active ? `
            <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line);">
              <h3 style="margin-bottom:8px;">${ctx.esc(active.subject)}</h3>
              ${active.messages.map((m) => `<div style="padding:8px 10px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px;"><strong>${ctx.esc(m.sender)} (${ctx.esc(m.role)})</strong><p style="margin-top:2px;">${ctx.esc(m.text)}</p></div>`).join('')}
              <form data-form="log-tkt-reply" style="display:flex;gap:8px;margin-top:10px;">
                <input name="reply" class="input" required placeholder="Type reply...">
                <button type="submit" class="btn btn--primary btn--sm">Send</button>
              </form>
            </div>` : ''}
        </div>
        <form class="form-card" data-form="log-ticket" novalidate>
          <div class="form-card__head"><h3>Raise New Support Ticket</h3></div>
          <div class="form-grid">
            <div class="field field--full"><label>Subject</label><input name="subject" class="input" required placeholder="Issue summary"></div>
            <div class="field"><label>Category</label><select name="category" class="select"><option>Fleet &amp; GPS Tracking</option><option>Shipment &amp; Booking Issue</option><option>Billing &amp; Invoices</option><option>System / Bug Report</option></select></div>
            <div class="field"><label>Priority</label><select name="priority" class="select"><option>MEDIUM</option><option>HIGH</option><option>CRITICAL</option></select></div>
            <div class="field field--full"><label>Description</label><textarea name="desc" class="textarea" required placeholder="Describe details..."></textarea></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn btn--primary">Submit Ticket</button></div>
        </form>
      </div>`;
  }

  function renderSettingsPage(user, ctx) {
    const L = ctx.state.logistics;
    const S = L.orgSettings;
    const tab = tabOf('settings', 'org');
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Organization, Roles &amp; GPS Integration</div>
          <h1>Settings, Permissions &amp; Webhooks.</h1>
          <p class="page-desc">Configure company GST/Bank profile, EN/HI interface labels, hardware GPS webhook tokens, sub-admins, and module feature flags.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn--outline" data-action="log-lang">${ctx.icon('refresh', 15)} Language: ${S.language === 'HI' ? 'हिन्दी (HI)' : 'English (EN)'}</button>
        </div>
      </div>
      ${subtabsHTML('settings', [['org', 'Organization & Bank'], ['gps-cfg', 'GPS Webhook & Fallback'], ['roles', 'Sub-Admins & Roles', L.subAdmins.length], ['flags', 'Feature Toggles']], tab)}`;

    if (tab === 'gps-cfg') {
      return `${head}
        <div class="form-card">
          <div class="form-card__head"><h3>Vehicle GPS Hardware Webhook &amp; Driver Mobile Fallback</h3>${statusTag(S.gps.isEnabled ? 'ACTIVE' : 'STOPPED', ctx)}</div>
          <div class="detail-specs" style="margin-bottom:14px;">
            <div><small>Protocol</small><strong>${ctx.esc(S.gps.provider)}</strong></div>
            <div><small>Fallback Timeout</small><strong>${S.gps.fallbackTimeout} sec</strong></div>
            <div><small>Speed Limit</small><strong>${S.gps.speedLimitKmph} km/h</strong></div>
            <div><small>Smart Geofence OFD</small><strong>${S.gps.smartGeofenceOfdPercent}% route</strong></div>
          </div>
          <div class="field" style="margin-bottom:10px;"><label>Webhook Endpoint</label><input class="input mono" readonly value="${ctx.esc(S.gps.webhookEndpoint)}"></div>
          <div class="field" style="margin-bottom:14px;"><label>X-GPS-Token (Device Auth)</label><div class="btn-row"><input class="input mono" readonly value="${ctx.esc(S.gps.webhookToken)}" style="flex:1"><button type="button" class="btn btn--primary btn--sm" data-action="log-rotate-gps">Rotate Token</button></div></div>
          <pre style="padding:12px;background:var(--paper-2);border:1px solid var(--line);border-radius:10px;font-size:12px;overflow:auto;">POST /api/vehicle-gps/webhook
{ "device_id": "IMEI_864201045982103", "latitude": 19.07609, "longitude": 72.87742, "speed": 58.2 }</pre>
        </div>`;
    }

    if (tab === 'roles') {
      return `${head}
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>User</th><th>Email</th><th>Role</th><th>Assigned Permissions</th><th>Status</th></tr></thead>
            <tbody>
              ${L.subAdmins.map((sa) => `
                <tr>
                  <td><strong>${ctx.esc(sa.name)}</strong></td>
                  <td class="mono">${ctx.esc(sa.email)}</td>
                  <td>${ctx.esc(sa.role)}</td>
                  <td>${ctx.esc(sa.permissions.join(', '))}</td>
                  <td>${statusTag(sa.status, ctx)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (tab === 'flags') {
      const items = [
        ['privateMarkaField', 'Private Marka Field in Bilty'],
        ['vehicleSelectInBilty', 'Vehicle Selection in Bilty'],
        ['driverSelectInBilty', 'Driver Selection in Bilty'],
        ['driverLoadingSteps', 'Driver Loading & Unloading Steps'],
        ['tbbPfCharges', 'TBB P/F Charges & Auto Invoice'],
        ['smartGeofence', 'Smart Geofence Auto-OFD at 90%']
      ];
      return `${head}
        <div class="feature-grid">
          ${items.map(([k, label]) => `<button type="button" class="feature-card${S.flags[k] ? ' is-selected' : ''}" data-action="log-flag" data-key="${k}"><strong>${label}</strong><span>${S.flags[k] ? 'Enabled' : 'Disabled'} · Click to toggle</span></button>`).join('')}
        </div>`;
    }

    return `${head}
      <form class="form-card" data-form="log-org" novalidate>
        <div class="form-card__head"><h3>Organization &amp; Bank Details</h3></div>
        <div class="form-grid">
          <div class="field"><label>Business Name</label><input name="orgName" class="input" value="${ctx.esc(S.orgName)}"></div>
          <div class="field"><label>GSTIN</label><input name="gstNumber" class="input mono" value="${ctx.esc(S.gstNumber)}"></div>
          <div class="field"><label>Bank Name</label><input name="bankName" class="input" value="${ctx.esc(S.bankName)}"></div>
          <div class="field"><label>Account Number</label><input name="accountNumber" class="input mono" value="${ctx.esc(S.accountNumber)}"></div>
          <div class="field"><label>IFSC</label><input name="ifscCode" class="input mono" value="${ctx.esc(S.ifscCode)}"></div>
          <div class="field"><label>Address</label><input name="address" class="input" value="${ctx.esc(S.address)}"></div>
        </div>
        <div class="form-actions"><button type="submit" class="btn btn--primary">Save Settings</button></div>
      </form>`;
  }

  function renderDriverPortalPage(route, user, ctx) {
    const L = ctx.state.logistics;
    const myShps = L.shipments.filter((s) => s.driverName === user.name || s.driverId === 'drv_1');
    if (route === 'overview' || route === 'assignments') {
      return `
        <div class="page-head">
          <div>
            <div class="eyebrow">Driver Mobile Portal</div>
            <h1>Welcome, ${ctx.esc(user.name)}.</h1>
            <p class="page-desc">View assigned loads, step through Loading → Transit → Unloading milestones, share live GPS, and upload POD.</p>
          </div>
          <div class="page-actions"><button type="button" class="btn btn--primary" data-action="nav" data-route="gps">${ctx.icon('gps', 16)} Open GPS Tracker</button></div>
        </div>
        <div class="table-card">
          <table class="data-table data-table--cards">
            <thead><tr><th>LR / Load</th><th>Route</th><th>Truck &amp; Cargo</th><th>Status</th><th>Update Milestone / POD</th></tr></thead>
            <tbody>
              ${myShps.map((s) => `
                <tr>
                  <td><strong class="mono">${ctx.esc(s.lrNumber)}</strong><div class="cell-sub">${ctx.esc(s.shipmentNumber)}</div></td>
                  <td><strong>${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))}</strong></td>
                  <td>${ctx.esc(s.vehicleNumber)}<div class="cell-sub">${s.weight} kg · ${ctx.esc(s.cargoMode)}</div></td>
                  <td>${statusTag(s.status, ctx)}<div class="cell-sub">${ctx.esc(s.driverStage)}</div></td>
                  <td class="cell-action">
                    <div class="btn-row">
                      ${s.status === 'ASSIGNED' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-milestone" data-id="${s.id}" data-stage="IN_TRANSIT">Start Transit</button>` : ''}
                      ${s.status === 'IN_TRANSIT' ? `<button type="button" class="btn btn--primary btn--xs" data-action="log-milestone" data-id="${s.id}" data-stage="OUT_FOR_DELIVERY">Out for Delivery</button>` : ''}
                      ${s.status === 'OUT_FOR_DELIVERY' || s.status === 'IN_TRANSIT' ? `<button type="button" class="btn btn--outline btn--xs" data-action="log-submit-pod" data-id="${s.id}">Upload POD</button>` : ''}
                    </div>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }
    return null;
  }

  function openTrackModal(shipmentIdOrQuery, ctx) {
    const L = ctx.state.logistics;
    const q = String(shipmentIdOrQuery || '').trim().toLowerCase();
    const s = L.shipments.find((x) => x.id === shipmentIdOrQuery || x.lrNumber.toLowerCase() === q || x.trackingNumber.toLowerCase() === q) || L.shipments[0];
    if (!s) return ctx.toast('No matching tracking / LR number found.', 'alert');
    const steps = ['Booked / Pending', 'In Transit', 'Out for Delivery', 'Delivered / POD'];
    const idx = s.status === 'COMPLETED' || s.status === 'DELIVERED' ? 3 : s.status === 'OUT_FOR_DELIVERY' ? 2 : s.status === 'IN_TRANSIT' ? 1 : 0;

    ctx.openModal(`
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Shipment Tracking">
        <div class="modal-head">
          <div>
            <div class="eyebrow">Public Shipment Tracker</div>
            <h2>${ctx.esc(s.trackingNumber)} · LR #${ctx.esc(s.lrNumber)}</h2>
          </div>
          <button type="button" class="icon-btn icon-btn--plain" data-action="close-modal">${ctx.icon('x', 18)}</button>
        </div>
        <div class="modal-body">
          <div class="detail-specs" style="margin-bottom:14px;">
            <div><small>Corridor</small><strong>${ctx.esc(ctx.shortCity(s.origin))} → ${ctx.esc(ctx.shortCity(s.destination))}</strong></div>
            <div><small>Current Status</small><strong>${ctx.esc(s.status.replace(/_/g, ' '))}</strong></div>
            <div><small>Truck / Driver</small><strong>${ctx.esc(s.vehicleNumber || 'Pending')}</strong></div>
            <div><small>Live Progress</small><strong>${s.routeProgress}% · ${s.speed} km/h</strong></div>
          </div>
          <div class="subtabs" style="margin-bottom:14px;">
            ${steps.map((st, i) => `<span class="subtab${i <= idx ? ' is-active' : ''}">${st}</span>`).join('')}
          </div>
          <div class="panel__head" style="padding:0 0 8px;"><strong>Tracking Timeline</strong></div>
          ${(s.events || []).map((ev) => `<div style="padding:8px 10px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px;"><strong>${ctx.esc(ev.status)} · ${ctx.esc(ev.location)}</strong><div class="cell-sub">${ctx.esc(ev.remarks)}</div></div>`).join('')}
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn--outline" data-action="close-modal">Close</button>
          <button type="button" class="btn btn--primary" data-action="log-print" data-kind="lr" data-id="${s.id}">Print LR / Bilty</button>
        </div>
      </div>`);
  }

  function handleAction(action, el, ctx) {
    const L = ctx.state.logistics;
    switch (action) {
      case 'log-tab':
        setTab(el.dataset.route, el.dataset.tab);
        ctx.renderApp();
        return true;
      case 'log-go':
        setTab(el.dataset.route, el.dataset.tab);
        ctx.navigate(el.dataset.route);
        return true;
      case 'log-trend':
        uiExt.trendDays = Number(el.dataset.days) || 14;
        ctx.renderApp();
        return true;
      case 'log-bilty-filter':
        uiExt.biltyFilter = el.dataset.val || 'ALL';
        ctx.renderApp();
        return true;
      case 'log-pod-filter':
        uiExt.podFilter = el.dataset.val || 'ALL';
        ctx.renderApp();
        return true;
      case 'log-report-pick':
        uiExt.reportTab = el.dataset.val || 'shipments';
        ctx.renderApp();
        return true;
      case 'log-tkt-pick':
        uiExt.activeTicketId = el.dataset.id;
        ctx.renderApp();
        return true;
      case 'log-track-shp':
        openTrackModal(el.dataset.id, ctx);
        return true;
      case 'log-track-lookup': {
        const inp = document.getElementById('publicTrackInput');
        openTrackModal(inp ? inp.value : '', ctx);
        return true;
      }
      case 'log-track-truck':
        ctx.ui.gpsTruckId = el.dataset.id;
        ctx.navigate('gps');
        return true;
      case 'log-print': {
        const s = L.shipments.find((x) => x.id === el.dataset.id);
        if (!s) return true;
        const html = window.JGRLData.buildPrintHTML(el.dataset.kind || 'lr', s, { ...L.orgSettings, activeTemplate: L.masterData.activeLrTemplate });
        ctx.openModal(`<div class="modal-card modal-card--lg"><div class="modal-head"><div><div class="eyebrow">Print Ready Preview</div><h2>LR #${ctx.esc(s.lrNumber)}</h2></div><button type="button" class="icon-btn icon-btn--plain" data-action="close-modal">${ctx.icon('x', 18)}</button></div><div class="modal-body">${html}</div><div class="modal-foot"><button type="button" class="btn btn--outline" data-action="close-modal">Close</button><button type="button" class="btn btn--primary" onclick="window.print()">Print / Save PDF</button></div></div>`);
        return true;
      }
      case 'log-print-raw': {
        const col = L[el.dataset.col] || [];
        const item = col.find((x) => x.id === el.dataset.id);
        if (!item) return true;
        const html = window.JGRLData.buildPrintHTML(el.dataset.kind || 'doc', item, L.orgSettings);
        ctx.openModal(`<div class="modal-card modal-card--lg"><div class="modal-head"><div><div class="eyebrow">Document Preview</div><h2>${ctx.esc(el.dataset.kind.toUpperCase())}</h2></div><button type="button" class="icon-btn icon-btn--plain" data-action="close-modal">${ctx.icon('x', 18)}</button></div><div class="modal-body">${html}</div><div class="modal-foot"><button type="button" class="btn btn--outline" data-action="close-modal">Close</button><button type="button" class="btn btn--primary" onclick="window.print()">Print / Save PDF</button></div></div>`);
        return true;
      }
      case 'log-export': {
        const kind = el.dataset.kind;
        if (kind === 'invoices') {
          window.JGRLData.exportCsv('jgrl-invoices.csv', ['Invoice', 'LR', 'Customer', 'Date', 'Total', 'Paid', 'Balance', 'Status'], L.invoices.map((i) => [i.invoiceNumber, i.lrNumber, i.customerName, i.invoiceDate, i.totalAmount, i.paidAmount, i.balanceAmount, i.status]));
        } else if (kind === 'ledger') {
          window.JGRLData.exportCsv('jgrl-ledger.csv', ['Customer', 'Invoices', 'Billed', 'Collected', 'Due'], ctx.customers().map((c) => {
            const invs = L.invoices.filter((i) => i.customerId === c.id);
            const b = invs.reduce((a, i) => a + i.totalAmount, 0);
            const p = invs.reduce((a, i) => a + i.paidAmount, 0);
            return [c.name, invs.length, b, p, b - p];
          }));
        } else {
          window.JGRLData.exportCsv(`jgrl-${kind}.csv`, ['LR Number', 'Shipment', 'Customer', 'Origin', 'Destination', 'Weight', 'Total', 'Status'], L.shipments.map((s) => [s.lrNumber, s.shipmentNumber, s.customerName, s.origin, s.destination, s.weight, s.charges?.totalAmount, s.status]));
        }
        ctx.toast(`Exported CSV (${kind}).`);
        return true;
      }
      case 'log-assign-status':
        ctx.commit((d) => {
          const a = d.logistics.assignments.find((x) => x.id === el.dataset.id);
          if (a) a.status = el.dataset.status;
        });
        ctx.toast(`Assignment marked ${el.dataset.status}.`);
        return true;
      case 'log-milestone':
        ctx.commit((d) => {
          const s = d.logistics.shipments.find((x) => x.id === el.dataset.id);
          if (!s) return;
          const st = el.dataset.stage;
          s.status = st;
          s.driverStage = st === 'DELIVERED' ? 'COMPLETED' : st === 'OUT_FOR_DELIVERY' ? 'AT_DELIVERY' : 'EN_ROUTE_TO_DELIVERY';
          s.routeProgress = st === 'DELIVERED' ? 100 : st === 'OUT_FOR_DELIVERY' ? 92 : 68;
          s.events.push({ time: new Date().toISOString(), status: st, location: s.destination, remarks: `Milestone updated to ${st}` });
        });
        ctx.toast(`Shipment milestone updated.`);
        return true;
      case 'log-drs-close':
        ctx.commit((d) => {
          const drs = d.logistics.drsList.find((x) => x.id === el.dataset.id);
          if (drs) { drs.status = 'COMPLETED'; drs.hasPendingPod = false; drs.deliveredCount = drs.totalLrs; }
        });
        ctx.toast('DRS closed.');
        return true;
      case 'log-mnf-step':
        ctx.commit((d) => {
          const m = d.logistics.manifests.find((x) => x.id === el.dataset.id);
          if (m) m.status = el.dataset.status;
        });
        ctx.toast(`Manifest updated to ${el.dataset.status}.`);
        return true;
      case 'log-submit-pod':
        ctx.commit((d) => {
          const s = d.logistics.shipments.find((x) => x.id === el.dataset.id);
          if (s) s.pod = { status: 'PENDING', url: 'assets/truck-container.jpg', uploadedAt: new Date().toISOString(), reviewedBy: null, rejectionReason: '' };
        });
        ctx.toast('POD photo uploaded & queued for verification.');
        return true;
      case 'log-view-pod': {
        const s = L.shipments.find((x) => x.id === el.dataset.id);
        if (s?.pod?.url) ctx.openDocModal(s.pod.url, `POD · LR #${s.lrNumber}`, `${s.origin} → ${s.destination} · Status: ${s.pod.status}`);
        return true;
      }
      case 'log-review-pod':
        ctx.commit((d) => {
          const s = d.logistics.shipments.find((x) => x.id === el.dataset.id);
          if (!s) return;
          s.pod.status = el.dataset.decision;
          if (el.dataset.decision === 'APPROVED') {
            s.status = 'COMPLETED';
            s.driverStage = 'COMPLETED';
            s.routeProgress = 100;
          } else {
            s.pod.rejectionReason = 'Please re-upload clearer signed receiver copy.';
          }
        });
        ctx.toast(`POD ${el.dataset.decision.toLowerCase()}.`);
        return true;
      case 'log-maint-done':
        ctx.commit((d) => {
          const m = d.logistics.maintenance.find((x) => x.id === el.dataset.id);
          if (m) m.status = 'COMPLETED';
        });
        ctx.toast('Maintenance completed.');
        return true;
      case 'log-fuel-dec':
        ctx.commit((d) => {
          const f = d.logistics.fuelLogs.find((x) => x.id === el.dataset.id);
          if (f) f.status = el.dataset.status;
        });
        ctx.toast(`Fuel slip ${el.dataset.status.toLowerCase()}.`);
        return true;
      case 'log-exp-dec':
        ctx.commit((d) => {
          const e = d.logistics.tripExpenses.find((x) => x.id === el.dataset.id);
          if (!e) return;
          e.status = el.dataset.status;
          const ts = d.logistics.tripSheets.find((t) => t.id === e.tripId);
          if (ts && e.status === 'APPROVED') ts.approvedExpenses += e.amount;
        });
        ctx.toast(`Expense ${el.dataset.status.toLowerCase()}.`);
        return true;
      case 'log-settle-trip':
        ctx.commit((d) => {
          const ts = d.logistics.tripSheets.find((x) => x.id === el.dataset.id);
          if (ts) { ts.settlementStatus = 'SETTLED'; ts.status = 'COMPLETED'; }
        });
        ctx.toast('Trip settlement closed.');
        return true;
      case 'log-hv-doc': {
        const hv = L.hiredVehicles.find((x) => x.id === el.dataset.id);
        if (hv) ctx.openDocModal('assets/truck-flatbed.jpg', `${el.dataset.doc} · ${hv.vehicleNumber}`, `Owner: ${hv.ownerName} (${hv.ownerPhone})`);
        return true;
      }
      case 'log-pay-vendor':
        ctx.commit((d) => {
          const ht = d.logistics.hiredTrips.find((x) => x.id === el.dataset.id);
          if (!ht || ht.balanceDue <= 0) return;
          d.logistics.hiredPayments.unshift({ id: 'hp_' + Date.now(), vendorId: ht.vendorId, hiredTripId: ht.id, amount: ht.balanceDue, date: window.JGRLData.dayOffset(0), mode: 'UPI', reference: 'UPI-' + String(Date.now()).slice(-6), notes: 'Final trip balance settled' });
          ht.balanceDue = 0;
          ht.paymentStatus = 'Paid';
        });
        ctx.toast('Vendor balance settled.');
        return true;
      case 'log-drv-gps':
        ctx.commit((d) => {
          const dr = d.logistics.drivers.find((x) => x.id === el.dataset.id);
          if (dr) dr.mobileGpsAllowed = !dr.mobileGpsAllowed;
        });
        return true;
      case 'log-att-set':
        ctx.commit((d) => { d.logistics.dailyAttendance[el.dataset.id] = el.dataset.status; });
        return true;
      case 'log-att-all':
        ctx.commit((d) => {
          d.logistics.drivers.filter((dr) => dr.driverType === 'FLEET').forEach((dr) => { d.logistics.dailyAttendance[dr.id] = 'PRESENT'; });
        });
        ctx.toast('Marked all fleet drivers Present.');
        return true;
      case 'log-pay-salary':
        ctx.commit((d) => {
          const sal = d.logistics.driverSalaries.find((x) => x.id === el.dataset.id);
          if (sal) { sal.paidAmount = sal.netSalary; sal.status = 'PAID'; }
        });
        ctx.toast('Driver salary paid in full.');
        return true;
      case 'log-inv-paid':
        ctx.commit((d) => {
          const inv = d.logistics.invoices.find((x) => x.id === el.dataset.id);
          if (!inv || inv.balanceAmount <= 0) return;
          const amt = inv.balanceAmount;
          inv.paidAmount = inv.totalAmount;
          inv.balanceAmount = 0;
          inv.status = 'PAID';
          d.logistics.payments.unshift({ id: 'pay_' + Date.now(), invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, customerId: inv.customerId, customerName: inv.customerName, amount: amt, date: window.JGRLData.dayOffset(0), method: 'BANK_TRANSFER', reference: 'AUTO-' + inv.invoiceNumber, notes: 'Auto-recorded on marking invoice as PAID', status: 'COMPLETED' });
        });
        ctx.toast('Invoice marked PAID & receipt logged.');
        return true;
      case 'log-tpl-pick':
        ctx.commit((d) => { d.logistics.masterData.activeLrTemplate = el.dataset.val; });
        ctx.toast(`Activated template: ${el.dataset.val}`);
        return true;
      case 'log-lang':
        ctx.commit((d) => { d.logistics.orgSettings.language = d.logistics.orgSettings.language === 'HI' ? 'EN' : 'HI'; });
        return true;
      case 'log-rotate-gps':
        ctx.commit((d) => { d.logistics.orgSettings.gps.webhookToken = 'jgrl_gps_' + Math.random().toString(36).slice(2, 12); });
        ctx.toast('GPS webhook token rotated.');
        return true;
      case 'log-flag':
        ctx.commit((d) => { const k = el.dataset.key; d.logistics.orgSettings.flags[k] = !d.logistics.orgSettings.flags[k]; });
        return true;
      default:
        return false;
    }
  }

  function handleSubmit(kind, form, ctx) {
    const fd = new FormData(form);
    const val = (k) => String(fd.get(k) || '').trim();
    const num = (k) => Math.max(0, Number(fd.get(k) || 0));

    if (kind === 'log-bilty') {
      const origin = val('origin'), destination = val('destination'), freight = num('freight');
      if (!origin || !destination || freight < 500) return ctx.toast('Enter valid origin, destination & freight.', 'alert');
      ctx.commit((d) => {
        const L = d.logistics;
        const lr = `${L.orgSettings.lrPrefix}${L.orgSettings.nextLrSeq++}`;
        const extras = num('extras'), advance = num('advance'), gstType = val('gstType');
        const taxable = freight + extras;
        const tax = gstType === 'NONE' ? 0 : Math.round(taxable * 0.05);
        const total = taxable + tax;
        const cust = d.users.find((u) => u.id === val('customerId'));
        const trk = d.trucks.find((t) => t.id === val('truckId'));
        const drv = trk ? L.drivers.find((dr) => dr.truckId === trk.id) : null;
        const shp = {
          id: 'shp_' + Date.now(), shipmentNumber: 'SHP-2027-' + lr.slice(-4), trackingNumber: 'SHP-2027-' + lr.slice(-4),
          lrNumber: lr, bookingDate: window.JGRLData.dayOffset(0), expectedDeliveryDate: window.JGRLData.dayOffset(3),
          customerId: cust?.id || 'u_aarav', customerName: cust?.name || 'Customer', origin, destination,
          shipmentType: val('cargoMode'), cargoMode: val('cargoMode'), deliveryType: val('deliveryType'),
          paymentMode: val('paymentMode'), ewayBillNumber: val('ewayBill'), privateMarka: 'JGRL-NEW',
          weight: num('weight'), sender: { name: val('senderName') || cust?.name, company: val('senderName') || 'Sender', mobile: cust?.phone || '9800000000' },
          receiver: { name: val('receiverName') || 'Consignee', company: val('receiverName') || 'Consignee', mobile: '9800000001' },
          items: [{ name: val('goodsName') || 'Cargo', hsn: '9965', qty: num('packages') || 1, unit: 'Pkgs', weight: num('weight'), rate: freight }],
          charges: { freight, loading: extras, gstRate: gstType === 'NONE' ? 0 : 5, gstType, taxAmount: tax, totalAmount: total, balanceAmount: Math.max(0, total - advance), pfToPay: 0, pfPaid: 0 },
          status: trk ? 'ASSIGNED' : 'UNASSIGNED', driverStage: 'TO_PICKUP', truckId: trk?.id || '', vehicleNumber: trk?.rcNumber || '',
          driverId: drv?.id || '', driverName: drv?.name || '', driverMobile: drv?.mobile || '',
          trackingSource: trk ? 'DRIVER_MOBILE' : 'NONE', trackingLabel: trk ? 'Driver Mobile' : 'Location pending', gpsState: trk ? 'LIVE' : 'NEVER',
          speed: trk ? 54 : 0, routeProgress: 12, pod: { status: 'NOT_SUBMITTED', url: null },
          events: [{ time: new Date().toISOString(), status: 'PENDING', location: origin, remarks: `LR #${lr} created` }]
        };
        L.shipments.unshift(shp);
        if (shp.paymentMode === 'TBB') {
          L.invoices.unshift({ id: 'inv_' + Date.now(), invoiceNumber: 'INV-2027-' + lr.slice(-3), invoiceType: 'SINGLE', shipmentId: shp.id, lrNumber: lr, customerId: shp.customerId, customerName: shp.customerName, invoiceDate: shp.bookingDate, dueDate: window.JGRLData.dayOffset(15), taxableAmount: taxable, taxAmount: tax, gstType, totalAmount: total, paidAmount: advance, balanceAmount: Math.max(0, total - advance), status: advance >= total ? 'PAID' : 'ISSUED' });
        }
      }, { render: false });
      setTab(ctx.ui.route || 'bilty', 'all');
      ctx.renderApp();
      ctx.toast('Bilty / LR created.');
      return true;
    }

    if (kind === 'log-pickup-challan') {
      ctx.commit((d) => {
        const L = d.logistics;
        const shp = L.shipments.find((s) => s.lrNumber === val('lrNumber')) || L.shipments[0];
        L.pickupChallans.unshift({ id: 'pc_' + Date.now(), challanNumber: 'PC-2027-0' + (121 + L.pickupChallans.length), challanDate: window.JGRLData.dayOffset(0), fleetMode: val('fleetMode'), challanType: val('challanType'), lrNumbers: [val('lrNumber')], origin: shp?.origin || 'Jaipur', destination: shp?.destination || 'Delhi', vehicleNumber: val('vehicleNumber'), driverName: val('driverName'), packages: 20, weight: shp?.weight || 12000, freight: shp?.charges?.freight || 26000, truckHireCharge: num('hireCharge'), netPayable: num('hireCharge'), status: 'ISSUED' });
      }, { render: false });
      setTab('challan', 'pickup');
      ctx.renderApp();
      ctx.toast('Pickup challan saved.');
      return true;
    }

    if (kind === 'log-crossing') {
      ctx.commit((d) => {
        const L = d.logistics;
        const f = num('ourFreight'), kv = num('kattVal'), km = val('kattMode');
        const katt = km === 'Percent (%)' ? Math.round((f * kv) / 100) : kv;
        L.crossings.unshift({ id: 'cr_' + Date.now(), memoNumber: 'CM-2027-00' + (16 + L.crossings.length), date: window.JGRLData.dayOffset(0), type: val('type'), grNumber: val('grNumber'), connectingTransport: val('transport') || 'Highway Partner', destStation: val('dest'), packages: 18, weight: 9500, freight: f + katt, ourFreight: f, pfAmount: 0, kattMode: km, kattAmount: katt, status: 'UNDER_CROSSING' });
      });
      ctx.toast('Crossing memo saved.');
      return true;
    }

    if (kind === 'log-gatepass') {
      ctx.commit((d) => {
        const L = d.logistics;
        const g = num('gross'), tds = num('tds');
        L.gatePasses.unshift({ id: 'gp_' + Date.now(), receiptNumber: 'GP-2027-00' + (43 + L.gatePasses.length), entryDate: window.JGRLData.dayOffset(0), grNumber: val('grNumber'), fromBranch: val('fromBranch'), toBranch: val('toBranch'), consignor: 'Jay Govardhan Branch', consignee: 'Consignee Party', packages: 16, weight: 11000, freight: g, labour: 0, ddCharge: 0, tds, netTotal: Math.max(0, g - tds), paymentMode: val('paymentMode') });
      });
      ctx.toast('Gate pass issued.');
      return true;
    }

    if (kind === 'log-realtime') {
      ctx.commit((d) => {
        const L = d.logistics;
        const shp = L.shipments.find((s) => s.lrNumber === val('lrNumber'));
        L.realtimeEntries.unshift({ id: 'rt_' + Date.now(), date: window.JGRLData.dayOffset(0), lrNumber: val('lrNumber'), truckNumber: shp?.vehicleNumber || 'Fleet', checkpoint: val('checkpoint') || 'Highway Checkpoint', sealNo: val('sealNo'), remarks: val('remarks') || 'Passed check', recordedBy: ctx.currentUser()?.name || 'Ops' });
      });
      ctx.toast('Realtime checkpost entry logged.');
      return true;
    }

    if (kind === 'log-assign') {
      ctx.commit((d) => {
        const L = d.logistics;
        const shp = L.shipments.find((s) => s.id === val('shipmentId'));
        const drv = L.drivers.find((dr) => dr.id === val('driverId'));
        if (!shp || !drv) return;
        shp.status = 'ASSIGNED';
        shp.vehicleNumber = val('vehicleNumber');
        shp.driverId = drv.id;
        shp.driverName = drv.name;
        shp.driverMobile = drv.mobile;
        shp.gpsState = 'LIVE';
        shp.trackingSource = 'DRIVER_MOBILE';
        shp.trackingLabel = 'Driver Mobile';
        L.assignments.unshift({ id: 'asg_' + Date.now(), shipmentId: shp.id, lrNumber: shp.lrNumber, origin: ctx.shortCity(shp.origin), destination: ctx.shortCity(shp.destination), vehicleNumber: shp.vehicleNumber, driverId: drv.id, driverName: drv.name, driverMobile: drv.mobile, fleetType: drv.driverType === 'HIRED' ? 'MARKET' : 'OWN', status: 'PENDING', assignedAt: new Date().toISOString() });
      });
      ctx.toast('Vehicle & driver assigned.');
      return true;
    }

    if (kind === 'log-drs') {
      ctx.commit((d) => {
        const L = d.logistics;
        L.drsList.unshift({ id: 'drs_' + Date.now(), drsNumber: 'DRS-2027-00' + (10 + L.drsList.length), date: window.JGRLData.dayOffset(0), city: val('city'), area: val('area'), vehicleNumber: val('vehicleNumber'), driverName: val('driverName'), lrNumbers: [val('lrNumber')], totalLrs: 1, deliveredCount: 0, totalToPay: 18500, hasPendingPod: true, status: 'OUT_FOR_DELIVERY' });
      });
      ctx.toast('Delivery Run Sheet dispatched.');
      return true;
    }

    if (kind === 'log-unloading') {
      ctx.commit((d) => {
        const L = d.logistics;
        const fr = num('freight'), hm = num('hamali'), adv = num('advance');
        L.unloadings.unshift({ id: 'um_' + Date.now(), manifestNumber: 'UM-2027-000' + (1 + L.unloadings.length), date: window.JGRLData.dayOffset(0), inwardNumber: L.unloadings.length + 1, manifestType: 'Transport', fromStation: val('fromStation'), toStation: val('toStation'), vehicleNumber: val('vehicleNumber'), lorryChallan: 'LC-' + (890 + L.unloadings.length), driverName: 'Driver', totalBilties: 1, totalPackages: 20, totalWeight: 10500, totalFreight: fr, unloadingCharge: hm, hamaliCharge: 0, tollAmt: 0, advancePaid: adv, settlementAmount: Math.max(0, fr - adv - hm), paymentMode: 'BANK_TRANSFER', status: 'SETTLED' });
      });
      ctx.toast('Inward unloading recorded & settled.');
      return true;
    }

    if (kind === 'log-manifest') {
      ctx.commit((d) => {
        const L = d.logistics;
        L.manifests.unshift({ id: 'mnf_' + Date.now(), manifestNumber: 'MNF-2027-00' + (20 + L.manifests.length), date: window.JGRLData.dayOffset(0), origin: val('origin'), destination: val('destination'), vehicleNumber: val('vehicleNumber'), driverName: val('driverName'), supervisor: 'Raju Sharma', lrNumbers: [val('lrNumber')], totalLrs: 1, totalPackages: 20, totalWeight: 12000, totalFreight: 28000, status: 'DRAFT' });
      });
      ctx.toast('Truck manifest created.');
      return true;
    }

    if (kind === 'log-maint') {
      ctx.commit((d) => {
        d.logistics.maintenance.unshift({ id: 'mnt_' + Date.now(), truckId: '', vehicleNumber: val('vehicleNumber'), serviceDate: window.JGRLData.dayOffset(0), serviceType: val('serviceType'), cost: num('cost'), odometerKm: 190000, nextService: window.JGRLData.dayOffset(60), notes: val('notes') || 'Routine maintenance', status: 'PENDING' });
      });
      ctx.toast('Maintenance logged.');
      return true;
    }

    if (kind === 'log-fuel') {
      ctx.commit((d) => {
        d.logistics.fuelLogs.unshift({ id: 'fl_' + Date.now(), truckId: '', vehicleNumber: val('vehicleNumber'), driverId: '', driverName: val('driverName'), date: window.JGRLData.dayOffset(0), liters: num('liters'), amount: num('amount'), odometer: 186500, station: val('station'), paymentMode: 'Cash', status: 'PENDING' });
      });
      ctx.toast('Fuel slip recorded.');
      return true;
    }

    if (kind === 'log-expense') {
      ctx.commit((d) => {
        const ts = d.logistics.tripSheets.find((x) => x.id === val('tripId'));
        d.logistics.tripExpenses.unshift({ id: 'exp_' + Date.now(), tripId: val('tripId'), lrNumber: ts?.lrNumber || '—', vehicleNumber: ts?.vehicleNumber || 'Truck', driverName: ts?.driverName || 'Driver', date: window.JGRLData.dayOffset(0), category: val('category'), amount: num('amount'), location: val('location'), description: val('description'), status: 'PENDING' });
      });
      ctx.toast('Trip expense submitted for approval.');
      return true;
    }

    if (kind === 'log-vendor') {
      ctx.commit((d) => {
        d.logistics.vendors.unshift({ id: 'vnd_' + Date.now(), name: val('name'), contactPerson: val('contact'), phone: val('phone'), email: '', city: val('city'), gstin: val('gstin'), status: 'Active' });
      });
      ctx.toast('Market transporter added.');
      return true;
    }

    if (kind === 'log-driver') {
      ctx.commit((d) => {
        d.logistics.drivers.unshift({ id: 'drv_' + Date.now(), name: val('name'), mobile: val('mobile'), licenseNumber: val('license'), licenseExpiry: window.JGRLData.dayOffset(365), driverType: val('driverType'), status: 'AVAILABLE', portalLinked: true, mobileGpsAllowed: true, payType: val('payType'), baseSalary: num('rate'), perTripRate: num('rate') });
      });
      ctx.toast('Driver registered.');
      return true;
    }

    if (kind === 'log-payment') {
      const invId = val('invoiceId');
      if (!invId) return ctx.toast('Select an unpaid invoice.', 'alert');
      ctx.commit((d) => {
        const inv = d.logistics.invoices.find((i) => i.id === invId);
        if (!inv) return;
        const amt = Math.min(inv.balanceAmount, num('amount'));
        inv.paidAmount += amt;
        inv.balanceAmount = Math.max(0, inv.totalAmount - inv.paidAmount);
        inv.status = inv.balanceAmount === 0 ? 'PAID' : 'PARTIAL';
        d.logistics.payments.unshift({ id: 'pay_' + Date.now(), invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, customerId: inv.customerId, customerName: inv.customerName, amount: amt, date: window.JGRLData.dayOffset(0), method: val('method'), reference: val('reference'), notes: 'Collected via Billing Desk', status: 'COMPLETED' });
      });
      ctx.toast('Customer payment recorded.');
      return true;
    }

    if (kind === 'log-ticket') {
      ctx.commit((d) => {
        d.logistics.supportTickets.unshift({ id: 'tkt_' + Date.now(), ticketNumber: 'TKT-' + String(Date.now()).slice(-6), subject: val('subject'), category: val('category'), priority: val('priority'), status: 'OPEN', createdBy: ctx.currentUser()?.name || 'User', createdAt: new Date().toISOString(), messages: [{ sender: ctx.currentUser()?.name || 'User', role: ctx.currentUser()?.role || 'Admin', at: new Date().toISOString(), text: val('desc') }] });
      });
      ctx.toast('Support ticket created.');
      return true;
    }

    if (kind === 'log-tkt-reply') {
      ctx.commit((d) => {
        const t = d.logistics.supportTickets.find((x) => x.id === uiExt.activeTicketId);
        if (t) t.messages.push({ sender: ctx.currentUser()?.name || 'User', role: ctx.currentUser()?.role || 'Admin', at: new Date().toISOString(), text: val('reply') });
      });
      return true;
    }

    if (kind === 'log-org') {
      ctx.commit((d) => {
        const s = d.logistics.orgSettings;
        s.orgName = val('orgName') || s.orgName;
        s.gstNumber = val('gstNumber') || s.gstNumber;
        s.bankName = val('bankName') || s.bankName;
        s.accountNumber = val('accountNumber') || s.accountNumber;
        s.ifscCode = val('ifscCode') || s.ifscCode;
        s.address = val('address') || s.address;
      });
      ctx.toast('Organization settings saved.');
      return true;
    }

    return false;
  }

  function renderRoute(route, user, ctx) {
    if (user.role === 'driver') {
      const dr = renderDriverPortalPage(route, user, ctx);
      if (dr != null) return dr;
    }
    switch (route) {
      case 'overview': return user.role === 'admin' ? renderAdminDashboard(user, ctx) : null;
      case 'bilty':
      case 'book-shipment': return renderBiltyPage(route, user, ctx);
      case 'challan': return renderChallanPage(user, ctx);
      case 'operations':
      case 'assignments': return renderOperationsPage(user, ctx);
      case 'manifest': return renderManifestPage(user, ctx);
      case 'pod': return renderPodPage(user, ctx);
      case 'fleet-master': return renderFleetMasterPage(user, ctx);
      case 'trips': return renderTripsPage(user, ctx);
      case 'vendors': return renderVendorsPage(user, ctx);
      case 'drivers': return renderDriversPage(user, ctx);
      case 'billing': return renderBillingPage(user, ctx);
      case 'ledger': return renderLedgerPage(user, ctx);
      case 'reports': return renderReportsPage(user, ctx);
      case 'master-data': return renderMasterDataPage(user, ctx);
      case 'notifications': return renderNotificationsPage(user, ctx);
      case 'support': return renderSupportPage(user, ctx);
      case 'settings': return renderSettingsPage(user, ctx);
      default: return null;
    }
  }

  window.JGRLViews = {
    uiExt,
    renderRoute,
    handleAction,
    handleSubmit,
    openTrackModal
  };
})();
