# NS-BENCH: Open Neural Stimulation Benchmark & Circuit Archetype Platform

[![GitHub Pages](https://img.shields.io/badge/Live%20Platform-GitHub%20Pages-blue?style=for-the-badge)](https://neural-stimulator.github.io/benchmark/)
[![Circuits Indexed](https://img.shields.io/badge/Circuits%20Indexed-223%2B-emerald?style=for-the-badge)](#)
[![Archetypes](https://img.shields.io/badge/Archetypes-7-purple?style=for-the-badge)](#)

An open-source benchmark dataset and discovery platform systematically evaluating **223+ verified silicon and biomedical neural stimulation and interface circuits**. Sourced directly from IEEE solid-state circuits, circuits and systems, and neuroengineering literature as grounded truth.

---

## 🏛️ The 7 Foundational Circuit Archetypes of Neural Stimulators

1. **Current-Controlled Stimulators (CCS)**: Precision current DACs with active/passive charge balancing and regulated cascodes.
2. **Dynamic Voltage Supply & Adiabatic (DVS)**: Inductive/switched-capacitor tracking loops minimizing headroom dropout ($V_{drop} \times I_{stim}$).
3. **High-Voltage BCD & Output Drivers**: $>12\text{ V}$ to $100\text{ V}$ compliance for deep tissue, epiretinal, and high-impedance interfaces.
4. **Voltage-Controlled Stimulators (VCS)**: Active pulse-clamp and H-bridge voltage stimulation.
5. **Charge-Controlled & Switched-Capacitor (QCS)**: Flying-capacitor charge metering and multi-phase capacitive pumps ensuring inherent DC blocking.
6. **High-Density & Distributed Modular**: Pad-pitch matched ($<0.05\ \text{mm}^2/\text{ch}$) and wireless floating micro-implants.
7. **Bidirectional Closed-Loop & Artifact-Tolerant**: Concurrent stimulation and low-noise recording with sub-millisecond artifact recovery.

---

## 🔍 Platform Features

- **Side-by-Side Comparator**: Select and compare up to 4 circuits across compliance, efficiency, driving current, power, and area.
- **Interactive Leaderboard**: Sort and filter across technology nodes (BCD, 55nm, FDSOI), biological validation (in-vivo/in-vitro), and circuit archetypes.
- **Grounded-Truth Data**: Every metric is tied to verified equations, schematic crops, and benchmark tables.

---

## 🚀 Local Development

To run the platform locally:
```bash
cd benchmark
python3 -m http.server 8000
```
Then navigate to `http://localhost:8000`.

---

## 📄 License
MIT License. Maintained by the **Neural Stimulation Lab**.
