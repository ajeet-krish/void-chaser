use crate::physics::constants::*;
use crate::physics::state::State;

pub struct Summary {
    pub status: u32,
    pub fuel_left_frac: f64,
    pub peak_alt_km: f64,
    pub min_dist_km: f64,
    pub tof_s: f64,
    pub arrival_speed_kms: f64,
}

impl Summary {
    pub fn to_array(&self) -> Vec<f64> {
        vec![
            self.status as f64,
            self.fuel_left_frac,
            self.peak_alt_km,
            self.min_dist_km,
            self.tof_s,
            self.arrival_speed_kms,
        ]
    }
}

pub fn classify(dest: u32, s: &State, _peak_alt: f64, min_dist: f64, stable_seconds: f64, crashed: bool, timed_out: bool, never_left_pad: bool) -> u32 {
    if never_left_pad {
        return 7;
    }
    if crashed {
        return 3;
    }
    if dest == DEST_ISS {
        let r = s.r();
        let v2 = s.vx * s.vx + s.vy * s.vy;
        let energy = 0.5 * v2 - MU_E / r;
        let h = s.x * s.vy - s.y * s.vx;
        if energy < 0.0 {
            let a = -MU_E / (2.0 * energy);
            let e2 = 1.0 + 2.0 * energy * h * h / (MU_E * MU_E);
            if e2 >= 0.0 {
                let peri = a * (1.0 - e2.sqrt()) - R_E;
                if peri > 100.0 {
                    return 0;
                }
            }
        }
        return 4;
    }
    if dest == DEST_MOON {
        let (mx, my) = crate::physics::forces::moon_position(s.t);
        let d = ((s.x - mx).powi(2) + (s.y - my).powi(2)).sqrt();
        let rel_vx = s.vx + MOON_N * my;
        let rel_vy = s.vy - MOON_N * mx;
        let rel_speed = (rel_vx * rel_vx + rel_vy * rel_vy).sqrt();
        let r_moon = s.r();
        let energy_moon = 0.5 * s.speed().powi(2) - MU_E / r_moon;
        if energy_moon >= 0.0 && r_moon > ESCAPE_R {
            return 1;
        }
        if d <= MOON_OK_DIST && rel_speed <= MOON_OK_SPEED {
            return 1;
        }
        if timed_out || (min_dist > MOON_OK_DIST && d > min_dist) {
            return 5;
        }
        return 4;
    }
    if dest == DEST_MARS || dest == DEST_DEEP {
        let r = s.r();
        let energy = 0.5 * s.speed().powi(2) - MU_E / r;
        if energy > 0.0 && r > ESCAPE_R {
            return 2;
        }
        if timed_out {
            return 6;
        }
        return 4;
    }
    6
}
