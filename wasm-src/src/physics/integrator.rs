use crate::physics::forces::acceleration;
use crate::physics::state::State;

/// Advances the state one fixed step with classical 4th order Runge-Kutta.
///
/// Thrust magnitude and heading are held constant across the step; thrust
/// and heading enter the force model through `acceleration`.
pub fn rk4_step(
    s: &State,
    dt: f64,
    thrust_kn: f64,
    heading_rad: f64,
    dest: u32,
    thrust_on: bool,
) -> State {
    let deriv = |st: &State| -> (f64, f64, f64, f64, f64) {
        let a = acceleration(st, thrust_kn, heading_rad, dest, thrust_on);
        (st.vx, st.vy, a.ax, a.ay, a.mdot)
    };

    let half = 0.5 * dt;

    let (k1x, k1y, k1vx, k1vy, k1m) = deriv(s);

    let s2 = State {
        t: s.t + half,
        x: s.x + half * k1x,
        y: s.y + half * k1y,
        vx: s.vx + half * k1vx,
        vy: s.vy + half * k1vy,
        m: s.m + half * k1m,
        ..*s
    };
    let (k2x, k2y, k2vx, k2vy, k2m) = deriv(&s2);

    let s3 = State {
        t: s.t + half,
        x: s.x + half * k2x,
        y: s.y + half * k2y,
        vx: s.vx + half * k2vx,
        vy: s.vy + half * k2vy,
        m: s.m + half * k2m,
        ..*s
    };
    let (k3x, k3y, k3vx, k3vy, k3m) = deriv(&s3);

    let s4 = State {
        t: s.t + dt,
        x: s.x + dt * k3x,
        y: s.y + dt * k3y,
        vx: s.vx + dt * k3vx,
        vy: s.vy + dt * k3vy,
        m: s.m + dt * k3m,
        ..*s
    };
    let (k4x, k4y, k4vx, k4vy, k4m) = deriv(&s4);

    State {
        t: s.t + dt,
        x: s.x + dt / 6.0 * (k1x + 2.0 * k2x + 2.0 * k3x + k4x),
        y: s.y + dt / 6.0 * (k1y + 2.0 * k2y + 2.0 * k3y + k4y),
        vx: s.vx + dt / 6.0 * (k1vx + 2.0 * k2vx + 2.0 * k3vx + k4vx),
        vy: s.vy + dt / 6.0 * (k1vy + 2.0 * k2vy + 2.0 * k3vy + k4vy),
        m: s.m + dt / 6.0 * (k1m + 2.0 * k2m + 2.0 * k3m + k4m),
        ..*s
    }
}
