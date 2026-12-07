# Windows HFM RTD read-only preparation

This folder contains a local diagnostic check for the proposed HFM Excel RTD route.

## What it does
- Checks whether Microsoft Excel is installed or registered.
- Checks whether the FX Blue RTD and command COM ProgIDs are registered.
- Saves a plain-text report beside the script.

## What it does not do
- Does not create COM objects or connect to a broker.
- Does not sign in or collect an HFM password.
- Does not enable RTD command acceptance.
- Does not read account details or submit, close, or modify orders.

## Before running
1. Download/install Excel RTD only through HFM's official Premium Trader Tools area.
2. Do not use installers from third-party download sites.
3. Do not enable the RTD application's Accept commands setting.
4. HFM must confirm that your HFM Platform account is supported and that broker-side stop-loss and take-profit can be attached and modified.

## Run
Open PowerShell in this folder and run:

    Set-ExecutionPolicy -Scope Process Bypass
    .\hfm-rtd-readonly-check.ps1

The script creates hfm-rtd-readonly-check.txt. Share that report here for interpretation. It contains local software-registration information, not broker credentials.

## Safety gate
HFM's RTD guide states that stop-loss and take-profit are not supported on its Tradable platform. HFM must clarify whether this applies to the current HFM Platform account. FOREX AI must remain in read-only/manual mode until compatibility and protective-stop support are confirmed.

The 0.5% per-trade risk limit is a policy target, not a guarantee against slippage, gaps, rejected orders, or platform outages. This diagnostic does not enable live execution.