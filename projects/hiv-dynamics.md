---
title: HIV dynamics under treatment
summary: A differential-equation model of how the virus and immune cells respond to antiretroviral drugs.
tags: [MATLAB, ODE modelling]
figure: decay
repo: https://github.com/pavlomaratheas/HIV-Dynamic-in-presence-of-Treatment
order: 2
---

This project models HIV infection under antiretroviral therapy, with drug efficacy that changes over time because of adherence and resistance.

## The model

Without treatment, the model follows healthy T cells $T_U$, infected T cells $T_I$ and free virus $V$:

$$
\begin{aligned}
\frac{dT_U}{dt} &= \lambda - \rho\, T_U - \kappa\, T_U V \\
\frac{dT_I}{dt} &= \kappa\, T_U V - \delta\, T_I \\
\frac{dV}{dt} &= N \delta\, T_I - c V
\end{aligned}
$$

Here $\lambda$ is the production rate of new T cells, $\rho$ and $\delta$ are the death rates of healthy and infected cells, $\kappa$ is the infection rate, $N$ is the number of virions produced per infected cell, and $c$ is the clearance rate of the virus.

Two time-varying efficacies describe the drugs: $\gamma(t)$ for reverse transcriptase inhibitors and $\eta(t)$ for protease inhibitors. Given together, their total efficacy is

$$
e(t) = 1 - \bigl(1-\gamma(t)\bigr)\bigl(1-\eta(t)\bigr)
$$

## Checking the solver

I solved the untreated model with both `ode45` and an implicit Euler method. The relative error between them was low and the system showed no significant stiffness, so I used `ode45` for the treated cases.
