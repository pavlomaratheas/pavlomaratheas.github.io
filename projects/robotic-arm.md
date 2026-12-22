---
title: Robotic arm for pharmaceutical packaging
summary: "Bachelor's thesis: a simulated arm that moves drug packages from a conveyor to a container."
year: 2023
tags: [MATLAB, Robotics]
figure: arm
repo: https://github.com/pavlomaratheas/Robotic-Arm-for-Pharmaceutical-Packaging
order: 4
---

My bachelor's thesis at the Polytechnic of Bari, "Design of a Robotic Arm for Transporting and Packaging Pharmaceuticals in MATLAB", was supervised by Prof. Michele Roccotelli.

## What it does

A simulated Robotis OpenManipulator picks small packages from a conveyor, moves them over a wall and places them in a container.

- Spline interpolation through the waypoints gives a smooth path.
- Inverse kinematics turns each point of the path into joint angles.
- The position of the gripper is checked against the wall during the movement.

The simulation is built with the MATLAB Robotics System Toolbox.
