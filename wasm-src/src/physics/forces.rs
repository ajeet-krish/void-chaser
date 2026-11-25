use crate::physics::constants::*;
use crate::physics::state::State;

pub struct Accel {
    pub ax: f64,
    pub ay: f64,
    pub mdot: f64,
}

pub fn moon_position(t: f64) -> (f64, f64) {
    let theta = MOON_THETA0 + MOON_N * t;
    (MOON_A * theta.cos(), MOON_A * theta.sin())
}

pub fn acceleration(s: &State, thrust_kn: f64, heading_rad: f64, dest: u32, thrust_on: bool) -> Accel {
    let r = s.r();
    let r3 = r * r * r;
    let mut ax = -MU_E * s.x / r3;
    let mut ay = -MU_E * s.y / r3;

    if dest == DEST_MOON {
        let (mx, my) = moon_position(s.t);
        let dx = s.x - mx;
        let dy = s.y - my;
        let d2 = dx * dx + dy * dy;
        let d3 = d2 * d2.sqrt();
        if d3 > 0.0 {
            ax -= MU_M * dx / d3;
            ay -= MU_M * dy / d3;
        }
    }

    let mut mdot = 0.0;
    if thrust_on {
        let t_accel = thrust_kn / s.m;
        ax += t_accel * heading_rad.cos();
        ay += t_accel * heading_rad.sin();
        mdot = -thrust_kn / V_EX;
    }

    let alt = s.r() - R_E;
    if alt > 0.0 && alt < ATM_CUTOFF_ALT {
        let rho = RHO0 * (-alt / H_ATM).exp();
        let speed = s.speed();
        if speed > 0.0 && s.m > 0.0 {
            let drag_mag = 0.5 * rho * speed * CD_A / s.m;
            ax -= drag_mag * s.vx;
            ay -= drag_mag * s.vy;
        }
    }

    Accel { ax, ay, mdot }
}
