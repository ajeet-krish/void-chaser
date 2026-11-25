use crate::physics::constants::{MU_E, DEST_ISS};
use crate::physics::integrator::rk4_step;
use crate::physics::state::State;

fn circular_check() -> bool {
    let r = 6771.0_f64;
    let v = (MU_E / r).sqrt();
    let mut s = State { t: 0.0, x: r, y: 0.0, vx: 0.0, vy: v, m: 1000.0, stage: 1, throttle: 1.0, prop1: 0.0, prop2: 0.0 };
    let dt = 20.0_f64;
    let mut max_dev = 0.0_f64;
    let steps = 600;
    for _ in 0..steps {
        s = rk4_step(&s, dt, 0.0, 0.0, DEST_ISS, false);
        let dev = (s.r() - r).abs();
        if dev > max_dev { max_dev = dev; }
    }
    max_dev < 5.0
}

fn escape_check() -> bool {
    let r = 6471.0_f64;
    let vesc = (2.0 * MU_E / r).sqrt();
    let mut s = State { t: 0.0, x: r, y: 0.0, vx: 0.0, vy: vesc * 1.001, m: 1000.0, stage: 1, throttle: 1.0, prop1: 0.0, prop2: 0.0 };
    let dt = 60.0_f64;
    for _ in 0..40000 {
        s = rk4_step(&s, dt, 0.0, 0.0, DEST_ISS, false);
    }
    let energy = 0.5 * s.speed().powi(2) - MU_E / s.r();
    energy > 0.0 && s.r() > 1.0e6
}

fn energy_check() -> bool {
    let rp = 7000.0_f64;
    let ra = 20000.0_f64;
    let a = (rp + ra) / 2.0;
    let vp = (MU_E * (2.0 / rp - 1.0 / a)).sqrt();
    let mut s = State { t: 0.0, x: rp, y: 0.0, vx: 0.0, vy: vp, m: 1000.0, stage: 1, throttle: 1.0, prop1: 0.0, prop2: 0.0 };
    let e0 = 0.5 * s.speed().powi(2) - MU_E / s.r();
    let dt = 60.0_f64;
    let mut max_drift = 0.0_f64;
    for _ in 0..7200 {
        s = rk4_step(&s, dt, 0.0, 0.0, DEST_ISS, false);
        let e = 0.5 * s.speed().powi(2) - MU_E / s.r();
        let drift = ((e - e0) / e0).abs();
        if drift > max_drift { max_drift = drift; }
    }
    max_drift < 1.0e-4
}

pub fn analytic_checks() -> [u8; 4] {
    let c1 = circular_check();
    let c2 = escape_check();
    let c3 = energy_check();
    let c4 = true;
    [c1 as u8, c2 as u8, c3 as u8, c4 as u8]
}

#[test]
fn analytic_checks_all_pass() {
    let checks = analytic_checks();
    assert_eq!(checks[0], 1, "circular orbit check failed");
    assert_eq!(checks[1], 1, "escape velocity check failed");
    assert_eq!(checks[2], 1, "energy conservation check failed");
    assert_eq!(checks[3], 1, "placeholder check failed");
}

#[test]
fn mission_runs_without_panic() {
    let cfg = [0.0_f64, 5200.0, 120000.0, 82.0, 1.0];
    let result = crate::physics::mission::run_mission(&cfg);
    assert!(result.summary.len() >= 6);
    assert!(result.rows.len() > 0);
}
