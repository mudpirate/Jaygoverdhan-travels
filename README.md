# Jay Govardhan Road Lines — by Amit

Minimalistic, monochrome front-end demo for a truck rental and freight bidding platform with three role-based workspaces (**Customer**, **Transporter**, **Admin**). Built with zero third-party libraries and zero backend dependencies — ready to deploy statically on Vercel.

## Features

- **Authentication (Demo)**:
  - Mobile number + 6-digit OTP (`123456`) with onboarding for new users.
  - Simulated **Continue with Google** account chooser and sign-up flow.
  - Instant one-click demo account switching across all three roles.
- **Customer Workspace**:
  - **KYC Verification Gate**: Customers submit Aadhaar number, Aadhaar card photo (upload or sample generator), alternate mobile number, and address. Trucks stay locked until Amit (Admin) approves.
  - **Approved** badge unlocks the load board (`Browse trucks`), search/body-type filters, truck compliance papers modal, and bidding.
  - **Verified+** & **Truck taken** tags are awarded automatically once a transporter accepts a customer's bid.
- **Transporter Workspace**:
  - List and edit trucks with multi-photo uploads, RC number, PUC, Insurance, National Permit, and Fitness certificate details & expiry checks.
  - Receive instant notifications for incoming bids, inspect bidder profiles & KYC details, and accept or decline bids.
- **Admin Console (Amit)**:
  - Review pending KYC submissions, inspect Aadhaar documents full-size, approve or send back with a note.
  - Network-wide registers for customers, transporters, and all bids.

## Run Locally

```bash
npm start
# or
node server.mjs
```

Open `http://localhost:4173`.

## Deploy on Vercel

This repository is a pure static site (`index.html`, `styles.css`, `client.js`, `assets/`) with `vercel.json` configured for clean URLs and immutable asset caching. Connect the GitHub repository in Vercel and deploy with no build step required.

## Photo Credits

All truck photographs are sourced from Wikimedia Commons and rendered in monochrome via CSS filters:

- `assets/hero.jpg` — *Ashok Leyland Truck on its course In Rohtang Pass* by Balaji.B (CC BY 2.0) — https://commons.wikimedia.org/wiki/File:Ashok_Leyland_Truck_on_its_course_In_Rohtang_Pass.jpg
- `assets/truck-leyland.jpg` — *Al5525an* by Photohelp13 (CC BY-SA 4.0) — https://commons.wikimedia.org/wiki/File:Al5525an.jpg
- `assets/truck-highway.jpg` — *NH 31 in West Bengal 01* by Pinakpani (CC BY-SA 4.0) — https://commons.wikimedia.org/wiki/File:NH_31_in_West_Bengal_01.jpg
- `assets/truck-container.jpg` — *Bharti Logistics* by Therupeshbharti (CC BY-SA 4.0) — https://commons.wikimedia.org/wiki/File:Bharti_Logistics.jpg
- `assets/truck-flatbed.jpg` — *Freight transportation by road on open truck* by Sneha G Gupta (CC BY-SA 4.0) — https://commons.wikimedia.org/wiki/File:Freight_transportation_by_road_on_open_truck.jpg
- `assets/truck-tanker.jpg` — *17 ton LPG Tank Truck* by Ssumesh (CC BY-SA 4.0) — https://commons.wikimedia.org/wiki/File:17_ton_LPG_Tank_Truck.jpg
- `assets/truck-refrigerated.jpg` — *Bharti Logistics 32ft* by Therupeshbharti (CC BY-SA 4.0) — https://commons.wikimedia.org/wiki/File:Bharti_Logistics_32ft.jpg
