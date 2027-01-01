(() => {
  'use strict';

  const dayOffset = (n) => {
    const d = new Date(Date.now() + n * 86400000);
    return d.toISOString().slice(0, 10);
  };
  const isoAgoH = (h) => new Date(Date.now() - h * 3600000).toISOString();

  const HI_LABELS = {
    'Dashboard': 'डैशबोर्ड',
    'LR / Bilty Entry': 'एलआर / बिल्टी एंट्री',
    'Challan & Crossing': 'चालान व क्रॉसिंग',
    'Operations & GPS': 'ऑपरेशंस व लाइव जीपीएस',
    'Manifest & Transit': 'मेनिफेस्ट व ट्रांजिट',
    'POD / Deliveries': 'पीओडी / डिलीवरी',
    'Fleet Master': 'फ्लीट मास्टर',
    'Trips & Settlement': 'ट्रिप व सेटलमेंट',
    'Vendor Management': 'वेंडर / हायर्ड ट्रक',
    'Driver & Payroll': 'ड्राइवर व सैलरी',
    'Billing & Invoices': 'बिलिंग व चालान/इनवॉइस',
    'Ledger Master': 'लेजर खाता',
    'Reports & Analytics': 'रिपोर्ट्स व एनालिटिक्स',
    'Master Data Setup': 'मास्टर डेटा व केवाईसी',
    'Notifications': 'नोटिफिकेशन',
    'Help & Support': 'हेल्प व सपोर्ट',
    'Settings': 'सेटिंग्स व परमिशन',
    'Rental & Bids': 'ट्रक रेंटल व बिड्स'
  };

  function seedLogistics(users, trucks) {
    const drivers = [
      { id: 'drv_1', name: 'Vikram Singh', mobile: '9829011201', licenseNumber: 'RJ14 20190048211', licenseExpiry: dayOffset(410), driverType: 'FLEET', status: 'IN_TRANSIT', truckId: 't_1', portalLinked: true, userId: 'u_driver', mobileGpsAllowed: true, payType: 'MONTHLY', baseSalary: 24000, perTripRate: 1800, city: 'Jaipur' },
      { id: 'drv_2', name: 'Balwinder Gill', mobile: '9814022304', licenseNumber: 'PB10 20180019442', licenseExpiry: dayOffset(290), driverType: 'FLEET', status: 'ASSIGNED', truckId: 't_2', portalLinked: true, userId: null, mobileGpsAllowed: true, payType: 'MONTHLY', baseSalary: 22500, perTripRate: 1600, city: 'Ludhiana' },
      { id: 'drv_3', name: 'Manoj Tiwari', mobile: '9826033405', licenseNumber: 'GJ18 20200077210', licenseExpiry: dayOffset(520), driverType: 'FLEET', status: 'IN_TRANSIT', truckId: 't_3', portalLinked: true, userId: null, mobileGpsAllowed: true, payType: 'MONTHLY', baseSalary: 21000, perTripRate: 1500, city: 'Ahmedabad' },
      { id: 'drv_4', name: 'Suresh Nair', mobile: '9840044506', licenseNumber: 'TN09 20170033891', licenseExpiry: dayOffset(195), driverType: 'FLEET', status: 'AVAILABLE', truckId: 't_4', portalLinked: true, userId: null, mobileGpsAllowed: true, payType: 'PER_TRIP', baseSalary: 14000, perTripRate: 2400, city: 'Chennai' },
      { id: 'drv_5', name: 'Dinesh Solanki', mobile: '9825055607', licenseNumber: 'GJ05 20160081442', licenseExpiry: dayOffset(145), driverType: 'FLEET', status: 'ASSIGNED', truckId: 't_5', portalLinked: true, userId: null, mobileGpsAllowed: false, payType: 'MONTHLY', baseSalary: 23000, perTripRate: 1700, city: 'Surat' },
      { id: 'drv_6', name: 'Rajesh Kulkarni', mobile: '9822066708', licenseNumber: 'MH12 20190090218', licenseExpiry: dayOffset(365), driverType: 'FLEET', status: 'IN_TRANSIT', truckId: 't_6', portalLinked: true, userId: null, mobileGpsAllowed: true, payType: 'MONTHLY', baseSalary: 22000, perTripRate: 1400, city: 'Pune' },
      { id: 'drv_7', name: 'Harpreet Brar', mobile: '9876077809', licenseNumber: 'PB08 20210012904', licenseExpiry: dayOffset(600), driverType: 'HIRED', status: 'AVAILABLE', truckId: 'hv_1', portalLinked: false, userId: null, mobileGpsAllowed: true, payType: 'PER_TRIP', baseSalary: 0, perTripRate: 2600, city: 'Ludhiana' }
    ];

    const shipments = [
      {
        id: 'shp_1', shipmentNumber: 'SHP-2026-1041', trackingNumber: 'SHP-2026-1041', lrNumber: '123456991',
        bookingDate: dayOffset(-2), expectedDeliveryDate: dayOffset(1), originalExpectedDeliveryDate: dayOffset(1),
        delayDays: 0, delayReason: '', customerId: 'u_aarav', customerName: 'Aarav Mehta',
        origin: 'Ludhiana, Punjab', destination: 'Jaipur, Rajasthan', shipmentType: 'FTL', cargoMode: 'FTL',
        deliveryType: 'Door', paymentMode: 'TBB', ewayBillNumber: 'EWB-581920441201', ewayBillExpiry: dayOffset(4),
        privateMarka: 'JGRL-LUD-01', weight: 18500, declaredValue: 1450000,
        sender: { name: 'Aarav Mehta', company: 'Mehta Textiles Pvt Ltd', mobile: '9876543210', city: 'Ludhiana', state: 'Punjab', gstin: '03AABCM1234K1Z9' },
        receiver: { name: 'Pankaj Jain', company: 'Jaipur Looms Depot', mobile: '9829088122', city: 'Jaipur', state: 'Rajasthan', gstin: '08AAECJ8812P1Z2' },
        items: [{ name: 'Cotton Yarn Rolls', hsn: '5205', qty: 42, unit: 'Bales', weight: 18500, rate: 38000 }],
        charges: { freight: 38000, loading: 2200, unloading: 1800, fuel: 1500, insurance: 900, halting: 0, other: 0, discount: 600, advance: 10000, gstRate: 5, gstType: 'IGST', taxAmount: 2190, totalAmount: 45990, balanceAmount: 35990, pfToPay: 0, pfPaid: 0 },
        status: 'IN_TRANSIT', driverStage: 'EN_ROUTE_TO_DELIVERY', loadingStatus: 'COMPLETED', unloadingStatus: 'PENDING',
        truckId: 't_1', vehicleNumber: 'PB 10 AB 3520', driverId: 'drv_1', driverName: 'Vikram Singh', driverMobile: '9829011201',
        trackingSource: 'DRIVER_MOBILE', trackingLabel: 'Driver Mobile + GPS', fallbackReason: 'MOBILE_ONLY', gpsState: 'LIVE',
        speed: 62, lat: 28.43, lon: 75.82, routeProgress: 65,
        pod: { status: 'NOT_SUBMITTED', url: null, uploadedAt: null, reviewedBy: null, rejectionReason: '' },
        events: [
          { time: isoAgoH(42), status: 'PENDING', location: 'Ludhiana, Punjab', remarks: 'LR #123456991 generated & verified' },
          { time: isoAgoH(34), status: 'ASSIGNED', location: 'Ludhiana Transport Nagar', remarks: 'Assigned to PB 10 AB 3520 (Vikram Singh)' },
          { time: isoAgoH(26), status: 'IN_TRANSIT', location: 'NH-52 Hisar Bypass', remarks: 'Dispatched with E-way bill verified' }
        ]
      },
      {
        id: 'shp_2', shipmentNumber: 'SHP-2026-1042', trackingNumber: 'SHP-2026-1042', lrNumber: '123456992',
        bookingDate: dayOffset(-1), expectedDeliveryDate: dayOffset(0), originalExpectedDeliveryDate: dayOffset(0),
        delayDays: 0, delayReason: '', customerId: 'u_priya', customerName: 'Priya Nair',
        origin: 'Delhi, Delhi', destination: 'Chandigarh, Punjab', shipmentType: 'FTL', cargoMode: 'Package-Wise',
        deliveryType: 'Door', paymentMode: 'TO_PAY', ewayBillNumber: 'EWB-581920441299', ewayBillExpiry: dayOffset(2),
        privateMarka: 'JGRL-DEL-09', weight: 14200, declaredValue: 820000,
        sender: { name: 'Rohan Batra', company: 'Batra Steel Traders', mobile: '9811044321', city: 'Delhi', state: 'Delhi', gstin: '07AAFCB1211A1Z4' },
        receiver: { name: 'Priya Nair', company: 'Chandigarh Infra Supplies', mobile: '9765432109', city: 'Chandigarh', state: 'Chandigarh', gstin: '04AABCN4412Q1Z8' },
        items: [{ name: 'TMT Steel Bars 12mm', hsn: '7214', qty: 18, unit: 'Bundles', weight: 14200, rate: 26000 }],
        charges: { freight: 26000, loading: 1500, unloading: 1200, fuel: 800, insurance: 500, halting: 0, other: 0, discount: 0, advance: 5000, gstRate: 5, gstType: 'IGST', taxAmount: 1500, totalAmount: 31500, balanceAmount: 26500, pfToPay: 0, pfPaid: 0 },
        status: 'OUT_FOR_DELIVERY', driverStage: 'AT_DELIVERY', loadingStatus: 'COMPLETED', unloadingStatus: 'IN_PROGRESS',
        truckId: 't_2', vehicleNumber: 'HR 55 AC 3718', driverId: 'drv_2', driverName: 'Balwinder Gill', driverMobile: '9814022304',
        trackingSource: 'DRIVER_MOBILE', trackingLabel: 'Driver Mobile', fallbackReason: 'MOBILE_ONLY', gpsState: 'LIVE',
        speed: 44, lat: 30.58, lon: 76.72, routeProgress: 92,
        pod: { status: 'PENDING', url: 'assets/truck-highway.jpg', uploadedAt: isoAgoH(1.5), reviewedBy: null, rejectionReason: '' },
        events: [
          { time: isoAgoH(22), status: 'PENDING', location: 'Delhi Okhla Yard', remarks: 'Bilty booked under To-Pay mode' },
          { time: isoAgoH(18), status: 'ASSIGNED', location: 'Delhi, Delhi', remarks: 'Driver Balwinder Gill accepted assignment' },
          { time: isoAgoH(8), status: 'IN_TRANSIT', location: 'Ambala NH-44', remarks: 'Crossed Ambala toll plaza' },
          { time: isoAgoH(1.5), status: 'OUT_FOR_DELIVERY', location: 'Chandigarh Industrial Area', remarks: 'Smart Geofence auto-marked OFD at 92% progress' }
        ]
      },
      {
        id: 'shp_3', shipmentNumber: 'SHP-2026-1043', trackingNumber: 'SHP-2026-1043', lrNumber: '123456993',
        bookingDate: dayOffset(-3), expectedDeliveryDate: dayOffset(-1), originalExpectedDeliveryDate: dayOffset(-2),
        delayDays: 1, delayReason: 'Auto-extended: Delivery overdue from original date (+1 day)', customerId: 'u_aarav', customerName: 'Aarav Mehta',
        origin: 'Ahmedabad, Gujarat', destination: 'Indore, Madhya Pradesh', shipmentType: 'Container', cargoMode: 'Item-Wise',
        deliveryType: 'Godown', paymentMode: 'TBB', ewayBillNumber: 'EWB-581920441345', ewayBillExpiry: dayOffset(3),
        privateMarka: 'FMCG-AMD-18', weight: 11800, declaredValue: 960000,
        sender: { name: 'Karan Shah', company: 'Gujarat Retail Distributors', mobile: '9825101122', city: 'Ahmedabad', state: 'Gujarat', gstin: '24AAACG4101K1Z5' },
        receiver: { name: 'Aarav Mehta', company: 'Malwa Consumer Goods', mobile: '9876543210', city: 'Indore', state: 'Madhya Pradesh', gstin: '23AACCM7721B1Z2' },
        items: [{ name: 'Packaged FMCG Cartons', hsn: '2106', qty: 320, unit: 'Boxes', weight: 11800, rate: 21500 }],
        charges: { freight: 21500, loading: 1100, unloading: 900, fuel: 700, insurance: 600, halting: 1200, other: 0, discount: 0, advance: 0, gstRate: 5, gstType: 'IGST', taxAmount: 1300, totalAmount: 27300, balanceAmount: 27300, pfToPay: 450, pfPaid: 0 },
        status: 'IN_TRANSIT', driverStage: 'EN_ROUTE_TO_DELIVERY', loadingStatus: 'COMPLETED', unloadingStatus: 'PENDING',
        truckId: 't_3', vehicleNumber: 'GJ 18 BT 3118', driverId: 'drv_3', driverName: 'Manoj Tiwari', driverMobile: '9826033405',
        trackingSource: 'VEHICLE_GPS', trackingLabel: 'Truck GPS IMEI', fallbackReason: 'NONE', gpsState: 'LIVE',
        speed: 58, lat: 22.86, lon: 74.92, routeProgress: 71,
        pod: { status: 'NOT_SUBMITTED', url: null, uploadedAt: null, reviewedBy: null, rejectionReason: '' },
        events: [
          { time: isoAgoH(60), status: 'PENDING', location: 'Ahmedabad Narol', remarks: 'Sealed container booking created' },
          { time: isoAgoH(45), status: 'IN_TRANSIT', location: 'Godhra Highway', remarks: 'In transit with GPS IMEI telemetry' }
        ]
      },
      {
        id: 'shp_4', shipmentNumber: 'SHP-2026-1044', trackingNumber: 'SHP-2026-1044', lrNumber: '123456994',
        bookingDate: dayOffset(-5), expectedDeliveryDate: dayOffset(-3), originalExpectedDeliveryDate: dayOffset(-3),
        delayDays: 0, delayReason: '', customerId: 'u_kabir', customerName: 'Kabir Singh',
        origin: 'Pune, Maharashtra', destination: 'Mumbai, Maharashtra', shipmentType: 'Refrigerated', cargoMode: 'FTL',
        deliveryType: 'Door', paymentMode: 'PAID', ewayBillNumber: 'EWB-581920440998', ewayBillExpiry: dayOffset(5),
        privateMarka: 'PHARMA-2C', weight: 8400, declaredValue: 2150000,
        sender: { name: 'Kabir Singh', company: 'Sahyadri BioPharma', mobile: '9898989898', city: 'Pune', state: 'Maharashtra', gstin: '27AAACS3391D1Z1' },
        receiver: { name: 'Nitin Joshi', company: 'JNPT Cold Hub', mobile: '9820123490', city: 'Mumbai', state: 'Maharashtra', gstin: '27AAACJ8821R1Z3' },
        items: [{ name: 'Temperature-Controlled Pharma Pallets', hsn: '3004', qty: 24, unit: 'Pallets', weight: 8400, rate: 19000 }],
        charges: { freight: 19000, loading: 1200, unloading: 1000, fuel: 0, insurance: 1400, halting: 0, other: 0, discount: 0, advance: 23730, gstRate: 5, gstType: 'CGST_SGST', taxAmount: 1130, totalAmount: 23730, balanceAmount: 0, pfToPay: 0, pfPaid: 0 },
        status: 'COMPLETED', driverStage: 'COMPLETED', loadingStatus: 'COMPLETED', unloadingStatus: 'COMPLETED',
        truckId: 't_6', vehicleNumber: 'MH 12 EF 1613', driverId: 'drv_6', driverName: 'Rajesh Kulkarni', driverMobile: '9822066708',
        trackingSource: 'DRIVER_MOBILE', trackingLabel: 'Completed', fallbackReason: 'NONE', gpsState: 'STOPPED',
        speed: 0, lat: 19.08, lon: 72.88, routeProgress: 100,
        pod: { status: 'APPROVED', url: 'assets/truck-refrigerated.jpg', uploadedAt: isoAgoH(28), reviewedBy: 'Amit', rejectionReason: '' },
        events: [
          { time: isoAgoH(72), status: 'PENDING', location: 'Pune Chakan', remarks: '2-8C Cold chain shipment created' },
          { time: isoAgoH(48), status: 'IN_TRANSIT', location: 'Mumbai-Pune Expressway', remarks: 'Active cold chain monitoring' },
          { time: isoAgoH(28), status: 'DELIVERED', location: 'Mumbai Bhiwandi', remarks: 'Signed POD uploaded by driver' },
          { time: isoAgoH(22), status: 'COMPLETED', location: 'Mumbai', remarks: 'POD approved by Amit · Account settled' }
        ]
      },
      {
        id: 'shp_5', shipmentNumber: 'SHP-2026-1045', trackingNumber: 'SHP-2026-1045', lrNumber: '123456995',
        bookingDate: dayOffset(0), expectedDeliveryDate: dayOffset(3), originalExpectedDeliveryDate: dayOffset(3),
        delayDays: 0, delayReason: '', customerId: 'u_priya', customerName: 'Priya Nair',
        origin: 'Chennai, Tamil Nadu', destination: 'Bengaluru, Karnataka', shipmentType: 'FTL', cargoMode: 'FTL',
        deliveryType: 'Door', paymentMode: 'TBB', ewayBillNumber: 'EWB-581920442100', ewayBillExpiry: dayOffset(6),
        privateMarka: 'MACH-TN-35', weight: 28000, declaredValue: 3200000,
        sender: { name: 'Vikas Rao', company: 'Southern Heavy Machines', mobile: '9840119988', city: 'Chennai', state: 'Tamil Nadu', gstin: '33AAECS5512J1Z7' },
        receiver: { name: 'Priya Nair', company: 'Peenya Industrial Plant', mobile: '9765432109', city: 'Bengaluru', state: 'Karnataka', gstin: '29AABCN4412Q1Z8' },
        items: [{ name: 'CNC Lathe Machinery Crate', hsn: '8458', qty: 4, unit: 'Crates', weight: 28000, rate: 31000 }],
        charges: { freight: 31000, loading: 2500, unloading: 2500, fuel: 1000, insurance: 1500, halting: 0, other: 0, discount: 500, advance: 0, gstRate: 5, gstType: 'IGST', taxAmount: 1900, totalAmount: 39900, balanceAmount: 39900, pfToPay: 0, pfPaid: 0 },
        status: 'UNASSIGNED', driverStage: 'TO_PICKUP', loadingStatus: 'PENDING', unloadingStatus: 'PENDING',
        truckId: 't_4', vehicleNumber: '', driverId: '', driverName: '', driverMobile: '',
        trackingSource: 'NONE', trackingLabel: 'Location pending', fallbackReason: 'VEHICLE_GPS_NOT_CONFIGURED', gpsState: 'NEVER',
        speed: 0, lat: 13.08, lon: 80.27, routeProgress: 10,
        pod: { status: 'NOT_SUBMITTED', url: null, uploadedAt: null, reviewedBy: null, rejectionReason: '' },
        events: [
          { time: isoAgoH(4), status: 'PENDING', location: 'Chennai Sriperumbudur', remarks: 'Awaiting vehicle & driver dispatch assignment' }
        ]
      },
      {
        id: 'shp_6', shipmentNumber: 'SHP-2026-1046', trackingNumber: 'SHP-2026-1046', lrNumber: '123456996',
        bookingDate: dayOffset(0), expectedDeliveryDate: dayOffset(2), originalExpectedDeliveryDate: dayOffset(2),
        delayDays: 0, delayReason: '', customerId: 'u_aarav', customerName: 'Aarav Mehta',
        origin: 'Surat, Gujarat', destination: 'Nagpur, Maharashtra', shipmentType: 'Tanker', cargoMode: 'FTL',
        deliveryType: 'Door', paymentMode: 'TBB', ewayBillNumber: 'EWB-581920442255', ewayBillExpiry: dayOffset(5),
        privateMarka: 'CHEM-ST-28', weight: 24000, declaredValue: 1850000,
        sender: { name: 'Ramesh Patel', company: 'Hazira Polychem Works', mobile: '9825991100', city: 'Surat', state: 'Gujarat', gstin: '24AAACH9921L1Z8' },
        receiver: { name: 'Aarav Mehta', company: 'Vidarbha Resin Plant', mobile: '9876543210', city: 'Nagpur', state: 'Maharashtra', gstin: '27AACCM7721B1Z2' },
        items: [{ name: 'Industrial Grade Glycol', hsn: '2905', qty: 1, unit: 'Tanker Load', weight: 24000, rate: 28500 }],
        charges: { freight: 28500, loading: 1000, unloading: 1000, fuel: 1200, insurance: 800, halting: 0, other: 0, discount: 0, advance: 5000, gstRate: 5, gstType: 'IGST', taxAmount: 1625, totalAmount: 34125, balanceAmount: 29125, pfToPay: 0, pfPaid: 0 },
        status: 'ASSIGNED', driverStage: 'AT_PICKUP', loadingStatus: 'IN_PROGRESS', unloadingStatus: 'PENDING',
        truckId: 't_5', vehicleNumber: 'GJ 05 DT 2830', driverId: 'drv_5', driverName: 'Dinesh Solanki', driverMobile: '9825055607',
        trackingSource: 'DRIVER_MOBILE', trackingLabel: 'Driver Mobile', fallbackReason: 'MOBILE_ONLY', gpsState: 'LIVE',
        speed: 55, lat: 21.16, lon: 76.33, routeProgress: 56,
        pod: { status: 'NOT_SUBMITTED', url: null, uploadedAt: null, reviewedBy: null, rejectionReason: '' },
        events: [
          { time: isoAgoH(6), status: 'PENDING', location: 'Surat Hazira', remarks: 'Tanker LR #123456996 generated' },
          { time: isoAgoH(3), status: 'ASSIGNED', location: 'Surat Bypass', remarks: 'Assigned to GJ 05 DT 2830 (Dinesh Solanki)' }
        ]
      }
    ];

    const pickupChallans = [
      { id: 'pc_1', challanNumber: 'PC-2026-0118', challanDate: dayOffset(-2), fleetMode: 'OWN', challanType: 'Branch Dispatch', lrNumbers: ['123456991'], origin: 'Ludhiana', destination: 'Jaipur', vehicleNumber: 'PB 10 AB 3520', driverName: 'Vikram Singh', packages: 42, weight: 18500, freight: 38000, truckHireCharge: 29500, netPayable: 29500, status: 'DISPATCHED' },
      { id: 'pc_2', challanNumber: 'PC-2026-0119', challanDate: dayOffset(-1), fleetMode: 'OWN', challanType: 'Pickup Run', lrNumbers: ['123456992'], origin: 'Delhi', destination: 'Chandigarh', vehicleNumber: 'HR 55 AC 3718', driverName: 'Balwinder Gill', packages: 18, weight: 14200, freight: 26000, truckHireCharge: 21000, netPayable: 21000, status: 'ISSUED' },
      { id: 'pc_3', challanNumber: 'PC-2026-0120', challanDate: dayOffset(0), fleetMode: 'MARKET', challanType: 'Local Delivery', lrNumbers: ['123456996'], origin: 'Surat', destination: 'Nagpur', vehicleNumber: 'GJ 05 DT 2830', driverName: 'Dinesh Solanki', packages: 1, weight: 24000, freight: 28500, truckHireCharge: 24500, netPayable: 24500, status: 'ISSUED' }
    ];

    const gatePasses = [
      { id: 'gp_1', receiptNumber: 'GP-2026-0041', entryDate: dayOffset(-1), grNumber: '123456992', fromBranch: 'Delhi Okhla', toBranch: 'Chandigarh Hub', consignor: 'Batra Steel Traders', consignee: 'Chandigarh Infra Supplies', packages: 18, weight: 14200, freight: 26000, labour: 1200, ddCharge: 500, tds: 260, netTotal: 27440, paymentMode: 'TO_PAY' },
      { id: 'gp_2', receiptNumber: 'GP-2026-0042', entryDate: dayOffset(-4), grNumber: '123456994', fromBranch: 'Pune Chakan', toBranch: 'Mumbai JNPT', consignor: 'Sahyadri BioPharma', consignee: 'JNPT Cold Hub', packages: 24, weight: 8400, freight: 19000, labour: 1000, ddCharge: 0, tds: 190, netTotal: 19810, paymentMode: 'PAID' }
    ];

    const crossings = [
      { id: 'cr_1', memoNumber: 'CM-2026-0014', date: dayOffset(-2), type: 'OUTWARD', grNumber: '123456993', connectingTransport: 'Malwa Express Carriers', destStation: 'Indore', packages: 320, weight: 11800, freight: 21500, ourFreight: 17800, pfAmount: 450, kattMode: 'Percent (%)', kattAmount: 1075, status: 'CROSSED' },
      { id: 'cr_2', memoNumber: 'CM-2026-0015', date: dayOffset(0), type: 'INWARD', grNumber: '123456991', connectingTransport: 'Punjab Linehaul Assoc.', destStation: 'Jaipur', packages: 42, weight: 18500, freight: 38000, ourFreight: 33200, pfAmount: 0, kattMode: 'Custom', kattAmount: 950, status: 'UNDER_CROSSING' }
    ];

    const manifests = [
      { id: 'mnf_1', manifestNumber: 'MNF-2026-0018', date: dayOffset(-2), origin: 'Ludhiana', destination: 'Jaipur', vehicleNumber: 'PB 10 AB 3520', driverName: 'Vikram Singh', supervisor: 'Raju Sharma', lrNumbers: ['123456991'], totalLrs: 1, totalPackages: 42, totalWeight: 18500, totalFreight: 45990, status: 'DISPATCHED' },
      { id: 'mnf_2', manifestNumber: 'MNF-2026-0019', date: dayOffset(-4), origin: 'Pune', destination: 'Mumbai', vehicleNumber: 'MH 12 EF 1613', driverName: 'Rajesh Kulkarni', supervisor: 'Sandeep Patil', lrNumbers: ['123456994'], totalLrs: 1, totalPackages: 24, totalWeight: 8400, totalFreight: 23730, status: 'RECEIVED' }
    ];

    const drsList = [
      { id: 'drs_1', drsNumber: 'DRS-2026-0009', date: dayOffset(0), city: 'Chandigarh', area: 'Industrial Phase I', vehicleNumber: 'HR 55 AC 3718', driverName: 'Balwinder Gill', lrNumbers: ['123456992'], totalLrs: 1, deliveredCount: 0, totalToPay: 31500, hasPendingPod: true, status: 'OUT_FOR_DELIVERY' },
      { id: 'drs_2', drsNumber: 'DRS-2026-0008', date: dayOffset(-4), city: 'Mumbai', area: 'Bhiwandi / JNPT', vehicleNumber: 'MH 12 EF 1613', driverName: 'Rajesh Kulkarni', lrNumbers: ['123456994'], totalLrs: 1, deliveredCount: 1, totalToPay: 0, hasPendingPod: false, status: 'COMPLETED' }
    ];

    const unloadings = [
      { id: 'um_1', manifestNumber: 'UM-2026-0001', date: dayOffset(-3), inwardNumber: 1, manifestType: 'Transport', fromStation: 'Pune', toStation: 'Mumbai', vehicleNumber: 'MH 12 EF 1613', lorryChallan: 'LC-882', driverName: 'Rajesh Kulkarni', totalBilties: 1, totalPackages: 24, totalWeight: 8400, totalFreight: 19000, unloadingCharge: 1000, hamaliCharge: 600, tollAmt: 480, advancePaid: 6000, settlementAmount: 13000, paymentMode: 'BANK_TRANSFER', status: 'SETTLED' }
    ];

    const realtimeEntries = [
      { id: 'rt_1', date: dayOffset(0), lrNumber: '123456991', truckNumber: 'PB 10 AB 3520', checkpoint: 'NH-52 Hisar Toll Plaza', sealNo: 'SL-88412', remarks: 'Seal intact, temperature & tyre check OK', recordedBy: 'Vikram Singh' },
      { id: 'rt_2', date: dayOffset(-1), lrNumber: '123456992', truckNumber: 'HR 55 AC 3718', checkpoint: 'Ambala Border', sealNo: 'SL-88403', remarks: 'Tarpaulin fastened, E-way cleared at checkpost', recordedBy: 'Balwinder Gill' }
    ];

    const assignments = [
      { id: 'asg_1', shipmentId: 'shp_1', lrNumber: '123456991', origin: 'Ludhiana', destination: 'Jaipur', vehicleNumber: 'PB 10 AB 3520', driverId: 'drv_1', driverName: 'Vikram Singh', driverMobile: '9829011201', fleetType: 'OWN', status: 'ACCEPTED', assignedAt: isoAgoH(36) },
      { id: 'asg_2', shipmentId: 'shp_2', lrNumber: '123456992', origin: 'Delhi', destination: 'Chandigarh', vehicleNumber: 'HR 55 AC 3718', driverId: 'drv_2', driverName: 'Balwinder Gill', driverMobile: '9814022304', fleetType: 'OWN', status: 'ACCEPTED', assignedAt: isoAgoH(19) },
      { id: 'asg_3', shipmentId: 'shp_6', lrNumber: '123456996', origin: 'Surat', destination: 'Nagpur', vehicleNumber: 'GJ 05 DT 2830', driverId: 'drv_5', driverName: 'Dinesh Solanki', driverMobile: '9825055607', fleetType: 'OWN', status: 'PENDING', assignedAt: isoAgoH(3) }
    ];

    const maintenance = [
      { id: 'mnt_1', truckId: 't_1', vehicleNumber: 'PB 10 AB 3520', serviceDate: dayOffset(-12), serviceType: 'Service', cost: 11800, odometerKm: 184200, nextService: dayOffset(48), notes: 'Engine oil, air filter & brake pad service', status: 'COMPLETED' },
      { id: 'mnt_2', truckId: 't_4', vehicleNumber: 'TN 09 CD 3532', serviceDate: dayOffset(4), serviceType: 'Tyre Change', cost: 28500, odometerKm: 210450, nextService: dayOffset(90), notes: 'Rear axle dual tyre replacement scheduled', status: 'PENDING' }
    ];

    const fuelLogs = [
      { id: 'fl_1', truckId: 't_1', vehicleNumber: 'PB 10 AB 3520', driverId: 'drv_1', driverName: 'Vikram Singh', date: dayOffset(-1), liters: 145, amount: 13050, odometer: 185920, station: 'IndianOil Highway NH-52', paymentMode: 'Fleet Card', status: 'APPROVED' },
      { id: 'fl_2', truckId: 't_2', vehicleNumber: 'HR 55 AC 3718', driverId: 'drv_2', driverName: 'Balwinder Gill', date: dayOffset(0), liters: 92, amount: 8280, odometer: 142110, station: 'HPCL Karnal Bypass', paymentMode: 'Cash', status: 'PENDING' }
    ];

    const tripSheets = [
      { id: 'ts_1', tripNumber: 'TS-2026-14', shipmentId: 'shp_1', lrNumber: '123456991', truckId: 't_1', vehicleNumber: 'PB 10 AB 3520', driverId: 'drv_1', driverName: 'Vikram Singh', origin: 'Ludhiana', destination: 'Jaipur', startDate: dayOffset(-2), endDate: dayOffset(1), startOdo: 185400, endOdo: 185920, revenue: 45990, driverAdvance: 10000, approvedExpenses: 14850, pendingExpenses: 850, fuelCost: 13050, driverSalary: 1800, status: 'IN_PROGRESS', settlementStatus: 'PENDING' },
      { id: 'ts_2', tripNumber: 'TS-2026-13', shipmentId: 'shp_4', lrNumber: '123456994', truckId: 't_6', vehicleNumber: 'MH 12 EF 1613', driverId: 'drv_6', driverName: 'Rajesh Kulkarni', origin: 'Pune', destination: 'Mumbai', startDate: dayOffset(-5), endDate: dayOffset(-4), startOdo: 98100, endOdo: 98255, revenue: 23730, driverAdvance: 4500, approvedExpenses: 4200, pendingExpenses: 0, fuelCost: 2600, driverSalary: 1400, status: 'COMPLETED', settlementStatus: 'SETTLED' },
      { id: 'ts_3', tripNumber: 'TS-2026-15', shipmentId: 'shp_2', lrNumber: '123456992', truckId: 't_2', vehicleNumber: 'HR 55 AC 3718', driverId: 'drv_2', driverName: 'Balwinder Gill', origin: 'Delhi', destination: 'Chandigarh', startDate: dayOffset(-1), endDate: dayOffset(0), startOdo: 141840, endOdo: 142110, revenue: 31500, driverAdvance: 6000, approvedExpenses: 5400, pendingExpenses: 1200, fuelCost: 8280, driverSalary: 1600, status: 'IN_PROGRESS', settlementStatus: 'PENDING' }
    ];

    const tripExpenses = [
      { id: 'exp_1', tripId: 'ts_1', lrNumber: '123456991', vehicleNumber: 'PB 10 AB 3520', driverName: 'Vikram Singh', date: dayOffset(-1), category: 'Toll Charge', amount: 1800, location: 'Jhunjhunu & Churu Toll', description: 'FASTag highway tolls', status: 'APPROVED' },
      { id: 'exp_2', tripId: 'ts_1', lrNumber: '123456991', vehicleNumber: 'PB 10 AB 3520', driverName: 'Vikram Singh', date: dayOffset(0), category: 'Bhata / Driver Allowance', amount: 850, location: 'Jaipur Bypass', description: 'Night halt allowance', status: 'PENDING' },
      { id: 'exp_3', tripId: 'ts_3', lrNumber: '123456992', vehicleNumber: 'HR 55 AC 3718', driverName: 'Balwinder Gill', date: dayOffset(0), category: 'Parking Charge', amount: 1200, location: 'Chandigarh Transport Area', description: 'Yard parking & entry', status: 'PENDING' },
      { id: 'exp_4', tripId: 'ts_2', lrNumber: '123456994', vehicleNumber: 'MH 12 EF 1613', driverName: 'Rajesh Kulkarni', date: dayOffset(-4), category: 'LoLo Charge', amount: 1600, location: 'JNPT Cold Terminal', description: 'Cold container dock fee', status: 'APPROVED' }
    ];

    const vendors = [
      { id: 'vnd_1', name: 'Mahalaxmi Highway Carriers', contactPerson: 'Mahesh Verma', phone: '9829044112', email: 'mahalaxmi@demo.in', city: 'Jaipur, Rajasthan', gstin: '08AAACM9912K1Z1', status: 'Active' },
      { id: 'vnd_2', name: 'Punjab Golden Fleet Syndicates', contactPerson: 'Harbhajan Gill', phone: '9814088332', email: 'punjabgolden@demo.in', city: 'Ludhiana, Punjab', gstin: '03AAACP6621M1Z8', status: 'Active' }
    ];

    const hiredVehicles = [
      { id: 'hv_1', vendorId: 'vnd_1', vehicleNumber: 'RJ 14 GH 8821', ownerName: 'Mahesh Verma', ownerPhone: '9829044112', driverName: 'Harpreet Brar', driverPhone: '9876077809', truckType: '32ft MXL Container', capacity: 18, rcNumber: 'RJ 14 GH 8821', aadhaarNumber: '623199401120', status: 'AVAILABLE' },
      { id: 'hv_2', vendorId: 'vnd_2', vehicleNumber: 'PB 07 TY 4410', ownerName: 'Harbhajan Gill', ownerPhone: '9814088332', driverName: 'Sukhdev Singh', driverPhone: '9814922110', truckType: '40ft Flatbed', capacity: 35, rcNumber: 'PB 07 TY 4410', aadhaarNumber: '741288309912', status: 'ON_TRIP' }
    ];

    const hiredTrips = [
      { id: 'ht_1', vendorId: 'vnd_1', hiredVehicleId: 'hv_1', lrNumber: '123456993', date: dayOffset(-3), fromCity: 'Ahmedabad', toCity: 'Indore', agreedFreight: 18500, advancePaid: 8000, dieselExpense: 0, balanceDue: 10500, paymentStatus: 'Partial' },
      { id: 'ht_2', vendorId: 'vnd_2', hiredVehicleId: 'hv_2', lrNumber: '123456991', date: dayOffset(-2), fromCity: 'Ludhiana', toCity: 'Jaipur', agreedFreight: 32000, advancePaid: 15000, dieselExpense: 5000, balanceDue: 12000, paymentStatus: 'Pending' }
    ];

    const hiredPayments = [
      { id: 'hp_1', vendorId: 'vnd_1', hiredTripId: 'ht_1', amount: 8000, date: dayOffset(-3), mode: 'UPI', reference: 'UPI-66120944', notes: 'Advance on dispatch' },
      { id: 'hp_2', vendorId: 'vnd_2', hiredTripId: 'ht_2', amount: 15000, date: dayOffset(-2), mode: 'Bank Transfer', reference: 'NEFT-99412011', notes: '50% advance for Ludhiana trip' }
    ];

    const loadingStaff = [
      { id: 'stf_1', empCode: 'EMP-101', name: 'Raju Sharma', mobile: '9828011223', designation: 'LOADER', branch: 'Jaipur Hub', salaryType: 'MONTHLY', salaryAmount: 14500, incentiveRate: 4, incentiveUnit: 'PER_QUINTAL', loadsCount: 14, earnedIncentive: 8420, status: 'Active' },
      { id: 'stf_2', empCode: 'EMP-102', name: 'Sandeep Patil', mobile: '9821044556', designation: 'SUPERVISOR', branch: 'Pune Chakan', salaryType: 'MONTHLY', salaryAmount: 18000, incentiveRate: 3, incentiveUnit: 'PER_QUINTAL', loadsCount: 19, earnedIncentive: 11250, status: 'Active' }
    ];

    const driverSalaries = [
      { id: 'sal_1', driverId: 'drv_1', month: 'December', year: 2026, workingDays: 30, presentDays: 27, tripsCount: 5, baseSalary: 24000, tripAllowance: 9000, advances: 5000, deductions: 0, netSalary: 28000, paidAmount: 28000, status: 'PAID' },
      { id: 'sal_2', driverId: 'drv_2', month: 'December', year: 2026, workingDays: 30, presentDays: 25, tripsCount: 4, baseSalary: 22500, tripAllowance: 6400, advances: 3000, deductions: 500, netSalary: 25400, paidAmount: 10000, status: 'PARTIAL' },
      { id: 'sal_3', driverId: 'drv_3', month: 'December', year: 2026, workingDays: 30, presentDays: 28, tripsCount: 6, baseSalary: 21000, tripAllowance: 9000, advances: 0, deductions: 0, netSalary: 30000, paidAmount: 0, status: 'PENDING' }
    ];

    const invoices = [
      { id: 'inv_1', invoiceNumber: 'INV-2026-101', invoiceType: 'SINGLE', shipmentId: 'shp_1', lrNumber: '123456991', customerId: 'u_aarav', customerName: 'Aarav Mehta', invoiceDate: dayOffset(-2), dueDate: dayOffset(13), taxableAmount: 43800, taxAmount: 2190, gstType: 'IGST', totalAmount: 45990, paidAmount: 10000, balanceAmount: 35990, status: 'PARTIAL', templateName: 'Compact Teal' },
      { id: 'inv_2', invoiceNumber: 'INV-2026-102', invoiceType: 'SINGLE', shipmentId: 'shp_3', lrNumber: '123456993', customerId: 'u_aarav', customerName: 'Aarav Mehta', invoiceDate: dayOffset(-3), dueDate: dayOffset(12), taxableAmount: 26000, taxAmount: 1300, gstType: 'IGST', totalAmount: 27300, paidAmount: 0, balanceAmount: 27300, status: 'ISSUED', templateName: 'Compact Teal' },
      { id: 'inv_3', invoiceNumber: 'INV-2026-103', invoiceType: 'SINGLE', shipmentId: 'shp_4', lrNumber: '123456994', customerId: 'u_kabir', customerName: 'Kabir Singh', invoiceDate: dayOffset(-5), dueDate: dayOffset(0), taxableAmount: 22600, taxAmount: 1130, gstType: 'CGST_SGST', totalAmount: 23730, paidAmount: 23730, balanceAmount: 0, status: 'PAID', templateName: 'Standard Navy' },
      { id: 'inv_4', invoiceNumber: 'INV-2026-104', invoiceType: 'MONTHLY_CONSOLIDATED', shipmentId: 'shp_6', lrNumber: '123456996', customerId: 'u_aarav', customerName: 'Aarav Mehta', invoiceDate: dayOffset(0), dueDate: dayOffset(15), taxableAmount: 32500, taxAmount: 1625, gstType: 'IGST', totalAmount: 34125, paidAmount: 5000, balanceAmount: 29125, status: 'PARTIAL', templateName: 'Compact Teal' }
    ];

    const payments = [
      { id: 'pay_1', invoiceId: 'inv_3', invoiceNumber: 'INV-2026-103', customerId: 'u_kabir', customerName: 'Kabir Singh', amount: 23730, date: dayOffset(-4), method: 'BANK_TRANSFER', reference: 'AUTO-INV-103', notes: 'Paid via NEFT on POD settlement', status: 'COMPLETED' },
      { id: 'pay_2', invoiceId: 'inv_1', invoiceNumber: 'INV-2026-101', customerId: 'u_aarav', customerName: 'Aarav Mehta', amount: 10000, date: dayOffset(-2), method: 'UPI', reference: 'UPI-40912833', notes: 'Booking advance received', status: 'COMPLETED' },
      { id: 'pay_3', invoiceId: 'inv_4', invoiceNumber: 'INV-2026-104', customerId: 'u_aarav', customerName: 'Aarav Mehta', amount: 5000, date: dayOffset(0), method: 'EASEBUZZ', reference: 'EZB-8812031', notes: 'Online gateway partial receipt', status: 'COMPLETED' }
    ];

    const cashMemos = [
      { id: 'cm_1', memoNumber: 'CASH-2026-019', date: dayOffset(-1), lrNumber: '123456992', partyName: 'Batra Steel Traders', route: 'Delhi → Chandigarh', mode: 'TO_PAY', amount: 5000, status: 'COLLECTED' }
    ];

    const masterData = {
      savedParties: [
        { id: 'prt_1', type: 'BOTH', name: 'Mehta Textiles Pvt Ltd', contact: 'Aarav Mehta', mobile: '9876543210', city: 'Ludhiana', state: 'Punjab', gstin: '03AABCM1234K1Z9' },
        { id: 'prt_2', type: 'CONSIGNEE', name: 'Jaipur Looms Depot', contact: 'Pankaj Jain', mobile: '9829088122', city: 'Jaipur', state: 'Rajasthan', gstin: '08AAECJ8812P1Z2' },
        { id: 'prt_3', type: 'CONSIGNOR', name: 'Batra Steel Traders', contact: 'Rohan Batra', mobile: '9811044321', city: 'Delhi', state: 'Delhi', gstin: '07AAFCB1211A1Z4' },
        { id: 'prt_4', type: 'CONSIGNEE', name: 'JNPT Cold Hub', contact: 'Nitin Joshi', mobile: '9820123490', city: 'Mumbai', state: 'Maharashtra', gstin: '27AAACJ8821R1Z3' }
      ],
      stations: [
        { id: 'st_1', code: 'LUD-01', name: 'Ludhiana Transport Nagar', city: 'Ludhiana', state: 'Punjab', stationType: 'ORIGIN_HUB', bookingAllowed: true, deliveryAllowed: true, status: 'Active' },
        { id: 'st_2', code: 'JAI-02', name: 'Jaipur Vishwakarma Yard', city: 'Jaipur', state: 'Rajasthan', stationType: 'MAIN_STATION', bookingAllowed: true, deliveryAllowed: true, status: 'Active' },
        { id: 'st_3', code: 'DEL-03', name: 'Delhi Sanjay Gandhi Nagar', city: 'Delhi', state: 'Delhi', stationType: 'ORIGIN_HUB', bookingAllowed: true, deliveryAllowed: true, status: 'Active' },
        { id: 'st_4', code: 'MUM-04', name: 'Mumbai Bhiwandi Bypass', city: 'Mumbai', state: 'Maharashtra', stationType: 'DELIVERY_POINT', bookingAllowed: false, deliveryAllowed: true, status: 'Active' },
        { id: 'st_5', code: 'AMD-05', name: 'Ahmedabad Narol Hub', city: 'Ahmedabad', state: 'Gujarat', stationType: 'ORIGIN_HUB', bookingAllowed: true, deliveryAllowed: true, status: 'Active' }
      ],
      packageTypes: ['Box / Carton', 'Cotton Bale', 'Pallet', 'Steel Bundle', 'Loose FTL', 'Drum / Tanker'],
      goodsTypes: ['Textiles & Yarn', 'TMT Steel & Hardware', 'FMCG Retail Cartons', 'Cold-Chain Pharma', 'Industrial Machinery', 'Chemicals (Non-Haz)'],
      expenseTypes: ['Fuel / Diesel', 'Toll Charge', 'Parking Charge', 'LoLo Charge', 'Tyre / Vehicle Repair', 'Bhata / Driver Allowance', 'Other Trip Expense'],
      activeLrTemplate: 'Compact Monochrome'
    };

    const supportTickets = [
      {
        id: 'tkt_1', ticketNumber: 'TKT-898701', subject: 'Hardware GPS webhook token verification for GJ 18 BT 3118',
        category: 'Fleet & GPS Tracking', priority: 'HIGH', status: 'IN_PROGRESS', createdBy: 'Gurpreet Singh', createdAt: isoAgoH(14),
        messages: [
          { sender: 'Gurpreet Singh', role: 'Transporter', at: isoAgoH(14), text: 'IMEI_864201045982103 is configured on Teltonika device. Please verify X-GPS-Token reception.' },
          { sender: 'Amit (Admin)', role: 'Admin', at: isoAgoH(6), text: 'Token verified and active. Fallback timeout set to 90 seconds if highway network drops.' }
        ]
      },
      {
        id: 'tkt_2', ticketNumber: 'TKT-898702', subject: 'Monthly consolidated TBB invoice for December dispatches',
        category: 'Billing & Invoices', priority: 'MEDIUM', status: 'OPEN', createdBy: 'Aarav Mehta', createdAt: isoAgoH(5),
        messages: [
          { sender: 'Aarav Mehta', role: 'Customer', at: isoAgoH(5), text: 'Please include LR #123456991 and #123456993 in one monthly GST statement.' }
        ]
      }
    ];

    const subAdmins = [
      { id: 'sa_1', name: 'Amit Bhadauriya', email: 'amit@jaygovardhan.in', role: 'Organization Admin', status: 'Active', permissions: ['ALL (79 Permissions)'] },
      { id: 'sa_2', name: 'Vikas Bind', email: 'vikas.ops@jaygovardhan.in', role: 'Sub-Admin (Operations)', status: 'Active', permissions: ['Dashboard', 'LR / Bilty Entry', 'Operations & GPS', 'POD / Deliveries'] }
    ];

    const orgSettings = {
      orgName: 'Jay Govardhan Road Lines',
      ownerName: 'Amit Bhadauriya',
      gstNumber: '08AABCJ4912K1Z5',
      panNumber: 'AABCJ4912K',
      address: 'Transport Nagar, Sikar Road, Jaipur, Rajasthan 302013',
      phone: '+91 90000 00000',
      email: 'ops@jaygovardhan.in',
      invoicePrefix: 'INV-2026-',
      lrPrefix: '12345',
      nextLrSeq: 997,
      bankName: 'HDFC Bank Ltd.',
      accountNumber: '50200048912041',
      ifscCode: 'HDFC0000412',
      language: 'EN',
      gps: {
        provider: 'GENERIC (REST Webhook Protocol)',
        isEnabled: true,
        fallbackTimeout: 90,
        speedLimitKmph: 80,
        webhookEndpoint: 'https://api.jaygovardhan.in/api/vehicle-gps/webhook',
        webhookToken: 'jgrl_gps_8f21a94b9b5c',
        smartGeofenceOfdPercent: 90
      },
      flags: {
        privateMarkaField: true,
        vehicleSelectInBilty: true,
        driverSelectInBilty: true,
        driverLoadingSteps: true,
        tbbPfCharges: true,
        smartGeofence: true
      }
    };

    const dailyAttendance = {};
    drivers.filter((d) => d.driverType === 'FLEET').forEach((d, idx) => {
      dailyAttendance[d.id] = idx % 4 === 3 ? 'LEAVE' : 'PRESENT';
    });

    return {
      shipments,
      pickupChallans,
      gatePasses,
      crossings,
      manifests,
      drsList,
      unloadings,
      realtimeEntries,
      assignments,
      maintenance,
      fuelLogs,
      tripSheets,
      tripExpenses,
      vendors,
      hiredVehicles,
      hiredTrips,
      hiredPayments,
      drivers,
      dailyAttendance,
      driverSalaries,
      loadingStaff,
      invoices,
      payments,
      cashMemos,
      masterData,
      supportTickets,
      subAdmins,
      orgSettings
    };
  }

  function ensureLogistics(state) {
    if (!state) return state;
    if (!state.users.some((u) => u.id === 'u_driver')) {
      state.users.push({
        id: 'u_driver',
        role: 'driver',
        name: 'Vikram Singh',
        phone: '9829011201',
        email: 'vikram.driver@demo.in',
        companyName: 'Govardhan Fleet Driver',
        city: 'Jaipur, Rajasthan',
        kycStatus: 'not_required',
        kyc: null,
        createdAt: isoAgoH(400),
        source: 'mobile'
      });
    }
    if (!state.logistics || typeof state.logistics !== 'object') {
      state.logistics = seedLogistics(state.users, state.trucks);
    }
    return state;
  }

  function exportCsv(filename, headers, rows) {
    const clean = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.map(clean).join(','), ...rows.map((r) => r.map(clean).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildPrintHTML(kind, item, org) {
    const headerTitle = {
      lr: 'LORRY RECEIPT / CONSIGNMENT NOTE (BILTY)',
      label: 'SHIPPING PACKAGE BARCODE LABEL',
      challan: 'PICKUP / DISPATCH CHALLAN',
      gatepass: 'BRANCH GATE PASS RECEIPT',
      manifest: 'LINE-HAUL TRUCK MANIFEST',
      invoice: 'TAX INVOICE (FREIGHT BILLING)',
      delivery: 'DELIVERY CHALLAN'
    }[kind] || 'LOGISTICS DOCUMENT';

    const bodyRows = (() => {
      if (kind === 'lr' || kind === 'delivery') {
        const c = item.charges || {};
        return `
          <div class="doc-grid">
            <div><small>LR / Bilty No.</small><strong>${item.lrNumber}</strong></div>
            <div><small>Shipment / Tracking</small><strong>${item.trackingNumber}</strong></div>
            <div><small>Booking Date</small><strong>${item.bookingDate}</strong></div>
            <div><small>Payment Mode</small><strong>${item.paymentMode}</strong></div>
            <div><small>Origin</small><strong>${item.origin}</strong></div>
            <div><small>Destination</small><strong>${item.destination}</strong></div>
          </div>
          <div class="doc-grid doc-grid--2">
            <div><small>Consignor (Sender)</small><strong>${item.sender?.company || item.sender?.name || '-'}</strong><p>GSTIN: ${item.sender?.gstin || 'N/A'} · ${item.sender?.mobile || ''}</p></div>
            <div><small>Consignee (Receiver)</small><strong>${item.receiver?.company || item.receiver?.name || '-'}</strong><p>GSTIN: ${item.receiver?.gstin || 'N/A'} · ${item.receiver?.mobile || ''}</p></div>
          </div>
          <table class="doc-tbl">
            <thead><tr><th>Description / Goods</th><th>HSN</th><th>Qty / Unit</th><th>Weight</th><th>Freight + Charges</th></tr></thead>
            <tbody>
              ${(item.items || []).map((it) => `<tr><td>${it.name}</td><td>${it.hsn || '9965'}</td><td>${it.qty} ${it.unit}</td><td>${it.weight} kg</td><td>₹${Number(c.freight || 0).toLocaleString('en-IN')}</td></tr>`).join('')}
            </tbody>
          </table>
          <div class="doc-totals">
            <div><span>E-Way Bill:</span> <strong>${item.ewayBillNumber || '—'}</strong></div>
            <div><span>Vehicle / Driver:</span> <strong>${item.vehicleNumber || 'Pending'} (${item.driverName || '—'})</strong></div>
            <div><span>GST (${c.gstRate || 5}% ${c.gstType || 'IGST'}):</span> <strong>₹${Number(c.taxAmount || 0).toLocaleString('en-IN')}</strong></div>
            <div><span>Total Net Payable:</span> <strong>₹${Number(c.totalAmount || 0).toLocaleString('en-IN')}</strong></div>
          </div>`;
      }
      if (kind === 'label') {
        return `
          <div style="border:2px solid #0a0a0a;padding:18px;border-radius:8px;max-width:440px;margin:0 auto;">
            <div style="display:flex;justify-content:space-between;font-weight:700;font-size:15px;">
              <span>${org.orgName}</span><span>LR #${item.lrNumber}</span>
            </div>
            <hr style="border:0;border-top:1px solid #0a0a0a;margin:10px 0;">
            <div style="font-size:20px;font-weight:700;margin-bottom:8px;">${item.origin.split(',')[0]} → ${item.destination.split(',')[0]}</div>
            <p style="margin:4px 0;"><strong>Tracking:</strong> ${item.trackingNumber} · <strong>Mode:</strong> ${item.paymentMode}</p>
            <p style="margin:4px 0;"><strong>To:</strong> ${item.receiver?.company || item.receiver?.name} (${item.receiver?.mobile})</p>
            <p style="margin:4px 0;"><strong>Weight:</strong> ${item.weight} kg · <strong>Marka:</strong> ${item.privateMarka || 'N/A'}</p>
            <div style="margin-top:14px;padding:10px;border:1px dashed #0a0a0a;text-align:center;letter-spacing:4px;font-weight:700;">|||| ||| || ||||| ${item.trackingNumber} ||||</div>
          </div>`;
      }
      if (kind === 'invoice') {
        return `
          <div class="doc-grid">
            <div><small>Invoice Number</small><strong>${item.invoiceNumber}</strong></div>
            <div><small>Invoice Type</small><strong>${item.invoiceType}</strong></div>
            <div><small>Invoice Date</small><strong>${item.invoiceDate}</strong></div>
            <div><small>Due Date</small><strong>${item.dueDate}</strong></div>
            <div><small>Billed To</small><strong>${item.customerName}</strong></div>
            <div><small>Status</small><strong>${item.status}</strong></div>
          </div>
          <table class="doc-tbl">
            <thead><tr><th>LR Reference</th><th>Taxable Freight</th><th>GST (${item.gstType})</th><th>Total Invoice</th><th>Paid</th><th>Balance</th></tr></thead>
            <tbody><tr><td>LR #${item.lrNumber}</td><td>₹${Number(item.taxableAmount).toLocaleString('en-IN')}</td><td>₹${Number(item.taxAmount).toLocaleString('en-IN')}</td><td>₹${Number(item.totalAmount).toLocaleString('en-IN')}</td><td>₹${Number(item.paidAmount).toLocaleString('en-IN')}</td><td><strong>₹${Number(item.balanceAmount).toLocaleString('en-IN')}</strong></td></tr></tbody>
          </table>
          <div class="doc-totals"><div><span>Bank Details:</span> <strong>${org.bankName} · A/C ${org.accountNumber} · IFSC ${org.ifscCode}</strong></div></div>`;
      }
      return `
        <div class="doc-grid">
          ${Object.entries(item).slice(0, 10).map(([k, v]) => `<div><small>${k}</small><strong>${Array.isArray(v) ? v.join(', ') : String(v ?? '—')}</strong></div>`).join('')}
        </div>`;
    })();

    return `
      <div class="print-doc">
        <div class="print-doc__head">
          <div>
            <strong>${org.orgName}</strong>
            <span>GSTIN: ${org.gstNumber} · ${org.address}</span>
          </div>
          <div class="print-doc__tag">${headerTitle}</div>
        </div>
        ${bodyRows}
        <div class="print-doc__foot">
          <span>System-generated by Jay Govardhan Road Lines · Template: ${org.activeTemplate || 'Compact Monochrome'}</span>
          <span>Authorized Signatory</span>
        </div>
      </div>`;
  }

  function translateLabel(label, lang) {
    if (lang !== 'HI') return label;
    return HI_LABELS[label] || label;
  }

  window.JGRLData = {
    seedLogistics,
    ensureLogistics,
    exportCsv,
    buildPrintHTML,
    translateLabel,
    dayOffset,
    isoAgoH
  };
})();
