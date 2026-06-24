# Structural Beam Analysis Tool

A browser-based tool for analyzing simply supported beams under a variety of loading conditions. Built with vanilla HTML, CSS, and JavaScript — no installs, no build step.

## What it does

Enter your beam geometry, support configuration, cross-section dimensions, and applied loads, then hit **Analyze beam** to instantly calculate:

- **Support reactions** at A and B
- **Shear force diagram** across the full beam length
- **Bending moment diagram** with peak moment value
- **Bending stress check** against a user-defined allowable stress limit (σ = Mc/I)

## Supports

Each support can be positioned anywhere along the beam and configured independently:

- **Pin** — resists vertical and horizontal forces
- **Roller** — resists vertical force only
- **Fixed** — resists forces and rotation (drawn as a wall)

## Load types

- **Point loads** — concentrated force at a specific position (kN)
- **Uniformly distributed loads (UDLs)** — intensity spread over a defined range (kN/m)
- **Concentrated moments** — applied moment at a specific position (kN·m), shown as a curved arrow on the beam diagram

Multiple loads of any combination can be applied in a single analysis.

## File structure

```text
structural-beam-analysis-tool/
├── index.html   # markup and structure
├── style.css    # styles, theming, dark mode
├── app.js       # engineering calculations and UI logic
└── README.md
## How to run

Open `index.html` in any browser.