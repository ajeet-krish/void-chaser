use wasm_bindgen::prelude::*;

pub mod physics {
    pub mod constants;
    pub mod state;
    pub mod forces;
    pub mod integrator;
    pub mod verdict;
    pub mod mission;
}

pub mod tests {
    pub mod verification;
}

use crate::physics::mission::run_mission;
use crate::tests::verification::analytic_checks;

#[wasm_bindgen]
pub fn run_mission_wasm(cfg: &[f64]) -> Vec<f64> {
    let result = run_mission(cfg);
    let mut out = Vec::with_capacity(result.summary.len() + result.rows.len());
    out.extend_from_slice(&result.summary);
    out.extend_from_slice(&result.rows);
    out
}

#[wasm_bindgen]
pub fn verify() -> Vec<f64> {
    let checks = analytic_checks();
    checks.iter().map(|&v| v as f64).collect()
}
