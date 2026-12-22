---
title: Deep learning for cardiac segmentation and landmark detection
summary: "Master's thesis: segmenting the heart chambers and finding anatomical landmarks in MRI."
year: 2026
tags: [PyTorch, Cardiac MRI, Segmentation]
figure: heart
order: 1
---

My master's thesis at the University of Bologna, "Deep Learning for Cardiac Chamber Segmentation and Anatomical Landmark Detection in MRI", was supervised by Prof. Cristiana Corsi together with Medis Medical Imaging.

## The problem

Measuring heart function or tissue properties from MRI starts with outlining the heart. Dividing the heart muscle into the standard AHA segments also needs reference points, so that the same region can be compared between patients.

## What I worked on

- Segmentation of the left ventricle (inner and outer wall) and of the right ventricle in cine MRI.
- A multi-task pipeline for T1, T2 and T2* maps that predicts the segmentation and the AHA reference points together.
- A comparison of four architectures: U-Net, DenseU-Net, ResU-Net50 and UNETR.

