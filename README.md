# Structural Beam Analysis Tool

A browser-based tool for analyzing simply supported beams under point loads and uniformly distributed loads (UDLs). Built with vanilla HTML, CSS, and JavaScript — no installs, no build step.

## What it does

Enter your beam geometry, cross-section dimensions, and applied loads, then hit **Analyze beam** to instantly calculate:

- **Support reactions** at A (pin) and B (roller)
- **Shear force diagram** across the full beam length
- **Bending moment diagram** with peak moment value
- **Bending stress check** against a user-defined allowable stress limit (σ = Mc/I)

## Supported load types

- **Point loads** — magnitude (kN) and position along the beam (m)
- **Uniformly distributed loads (UDLs)** — intensity (kN/m) with a defined start and end position

Multiple loads of either type can be combined in a single analysis.

## File structure

```
beam-analysis/
├── index.html   # markup and structure
├── style.css    # styles, theming, dark mode
├── app.js       # engineering calculations and UI logic
└── README.md
```

## How to run

Open `index.html` in any browser — that's it.