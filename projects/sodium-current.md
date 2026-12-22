---
title: Recovery of the sodium current from inactivation
summary: A Simulink model of how sodium channels recover between two voltage pulses.
tags: [Simulink, MATLAB, Electrophysiology]
figure: pulses
repo: https://github.com/pavlomaratheas/Inactivation-Protocol-of-Sodium-current
order: 3
---

After a voltage pulse, sodium channels need time before they can open fully again. This project simulates the standard protocol for measuring that recovery: two pulses separated by an adjustable interval.

## How it works

The channel equations are implemented in Simulink, and a MATLAB script varies the interval $\tau$ between the pulses.

- With a short interval, the channels are only partly recovered and the second current is smaller.
- With a long enough interval, the second current returns to its normal peak.

Dividing the second peak by the first for each interval gives an exponential curve. It describes how the inactivation gate $h$ recovers, and yields its time constant.
