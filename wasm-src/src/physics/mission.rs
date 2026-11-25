use crate::physics::constants::*;
use crate::physics::integrator::rk4_step;
use crate::physics::state::State;
use crate::physics::verdict::{Summary, classify};

pub struct MissionResult {
    pub summary: Vec<f64>,
    pub rows: Vec<f64>,
}

pub fn run_mission(cfg: &[f64]) -> MissionResult {
    let dest = cfg[0] as u32;
    let thrust_kn = cfg[1];
    let prop_kg = cfg[2];
    let angle_deg = cfg[3];
    let staging = cfg[4] != 0.0;

    let prop1 = if staging { prop_kg * STAGE1_PROP_FRAC } else { prop_kg };
    let prop2 = if staging { prop_kg * (1.0 - STAGE1_PROP_FRAC) } else { 0.0 };
    let dry = if staging { PAYLOAD_MASS + STAGE1_DRY + STAGE2_DRY } else { PAYLOAD_MASS + STAGE2_DRY };
    let m0 = dry + prop1 + prop2;

    let g0 = MU_E / (R_E * R_E);
    let twr = thrust_kn / (m0 * g0);
    let never_left_pad = twr < TWR_MIN;

    let angle = angle_deg * std::f64::consts::PI / 180.0;
    let mut s = State {
        t: 0.0,
        x: R_E,
        y: 0.0,
        vx: 0.0,
        vy: 0.0,
        m: m0,
        stage: 1,
        throttle: 1.0,
        prop1,
        prop2,
    };

    let cap = if dest == DEST_ISS { CAP_ISS } else { CAP_DEEP };
    let mut peak_alt = 0.0_f64;
    let mut min_dist = f64::INFINITY;
    let mut stable_seconds = 0.0_f64;
    let mut crashed = false;
    let mut timed_out = false;
    let mut rows: Vec<f64> = Vec::new();
    let mut steps = 0_u64;
    let mut coast_remaining = 0.0_f64;
    let mut inserted = false;

    rows.extend_from_slice(&[s.t, s.x, s.y, s.vx, s.vy, s.m, s.stage as f64, s.throttle]);

    while s.t < cap {
        let in_coast = coast_remaining > 0.0;
        let prop_now = if s.stage == 1 { s.prop1 } else { s.prop2 };
        let thrust_on = !in_coast && prop_now > 0.0 && !never_left_pad && !inserted;

        let r_now = s.r();
        let alt_now = r_now - R_E;
        let radial = s.y.atan2(s.x);
        let pitch = (alt_now / 80.0).clamp(0.0, 1.0);
        let heading = if s.t <= 10.0 {
            radial + angle
        } else {
            radial + pitch * std::f64::consts::FRAC_PI_2
        };

        let dt = if thrust_on || s.r() < 2.0 * R_E { 0.1 } else { 1.0 };
        s = rk4_step(&s, dt, thrust_kn, heading, dest, thrust_on);

        if thrust_on {
            if s.stage == 1 {
                s.prop1 = (s.prop1 - thrust_kn / V_EX * dt).max(0.0);
            } else {
                s.prop2 = (s.prop2 - thrust_kn / V_EX * dt).max(0.0);
            }
        }

        if staging && s.stage == 1 && s.prop1 <= 0.0 && coast_remaining <= 0.0 {
            s.stage = 2;
            s.m = (s.m - STAGE1_DRY).max(PAYLOAD_MASS);
            coast_remaining = COAST_GAP;
        }
        if coast_remaining > 0.0 {
            coast_remaining = (coast_remaining - dt).max(0.0);
        }

        let r = s.r();
        let alt = r - R_E;
        if dest == DEST_ISS && !inserted {
            let v2 = s.vx * s.vx + s.vy * s.vy;
            let energy = 0.5 * v2 - MU_E / r;
            let h = s.x * s.vy - s.y * s.vx;
            if energy < 0.0 {
                let a = -MU_E / (2.0 * energy);
                let e2 = 1.0 + 2.0 * energy * h * h / (MU_E * MU_E);
                if e2 >= 0.0 {
                    let peri = a * (1.0 - e2.sqrt()) - R_E;
                    let apo = a * (1.0 + e2.sqrt()) - R_E;
                    if peri > 150.0 {
                        inserted = true;
                    }
                }
            }
        }
        if alt > peak_alt { peak_alt = alt; }
        if peak_alt > 50.0 && alt <= CRASH_ALT { crashed = true; break; }

        if dest == DEST_MOON {
            let (mx, my) = crate::physics::forces::moon_position(s.t);
            let d = ((s.x - mx).powi(2) + (s.y - my).powi(2)).sqrt();
            if d < min_dist { min_dist = d; }
        } else {
            if alt < min_dist { min_dist = alt; }
        }

        if dest == DEST_ISS && alt >= TARGET_ISS_ALT_MIN && alt <= TARGET_ISS_ALT_MAX {
            let v_circ = (MU_E / r).sqrt();
            let speed = s.speed();
            let vr = (s.x * s.vx + s.y * s.vy) / r;
            if (speed - v_circ).abs() / v_circ <= 0.05 && vr.abs() <= 0.05 {
                stable_seconds += dt;
            } else {
                stable_seconds = 0.0;
            }
        }

        steps += 1;
        if steps % 20 == 0 {
            rows.extend_from_slice(&[s.t, s.x, s.y, s.vx, s.vy, s.m, s.stage as f64, s.throttle]);
        }

        if s.t >= cap {
            timed_out = true;
            break;
        }
    }

    rows.extend_from_slice(&[s.t, s.x, s.y, s.vx, s.vy, s.m, s.stage as f64, s.throttle]);

    let min_dist_clamped = if min_dist.is_finite() { min_dist } else { 0.0 };
    let status = classify(dest, &s, peak_alt, min_dist_clamped, stable_seconds, crashed, timed_out, never_left_pad);
    let initial_prop = prop1 + prop2;
    let fuel_left = (s.prop1 + s.prop2) / initial_prop.max(1.0);
    let summary = Summary {
        status,
        fuel_left_frac: fuel_left,
        peak_alt_km: peak_alt,
        min_dist_km: min_dist_clamped,
        tof_s: s.t,
        arrival_speed_kms: s.speed(),
    };

    MissionResult {
        summary: summary.to_array(),
        rows,
    }
}
