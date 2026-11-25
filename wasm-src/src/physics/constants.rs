//! Physics and mission constants for Launch Lab.
//!
//! All units are kilometers, seconds, kilograms, and radians unless the
//! constant name indicates otherwise.

// Orbital mechanics
pub const MU_E: f64 = 398600.4418;
pub const R_E: f64 = 6371.0;
pub const MU_M: f64 = 4902.8;
pub const MOON_A: f64 = 384400.0;
pub const MOON_N: f64 = 2.649e-6;
pub const MOON_THETA0: f64 = 0.6;

// Atmosphere
pub const RHO0: f64 = 1.225e9;
pub const H_ATM: f64 = 8.5;
pub const ATM_CUTOFF_ALT: f64 = 100.0;
pub const CD_A: f64 = 2.5e-6;

// Propulsion
pub const G0: f64 = 9.80665e-3;
pub const ISP: f64 = 450.0;
pub const V_EX: f64 = ISP * G0;
pub const PAYLOAD_MASS: f64 = 5000.0;
pub const STAGE1_DRY: f64 = 5000.0;
pub const STAGE2_DRY: f64 = 3000.0;
pub const STAGE1_PROP_FRAC: f64 = 0.6;
pub const COAST_GAP: f64 = 0.5;
pub const TWR_MIN: f64 = 1.05;

// Mission targets
pub const TARGET_ISS_ALT_MIN: f64 = 350.0;
pub const TARGET_ISS_ALT_MAX: f64 = 450.0;
pub const MOON_OK_DIST: f64 = 30000.0;
pub const MOON_OK_SPEED: f64 = 2.5;
pub const ESCAPE_R: f64 = 500000.0;
pub const MARS_CONE_DEG: f64 = 30.0;
pub const DEEP_CONE_DEG: f64 = 20.0;

// Failure and stability checks
pub const CRASH_ALT: f64 = 10.0;
pub const STABLE_SECONDS: f64 = 60.0;

// Design search bounds
pub const THRUST_MIN_KN: f64 = 1500.0;
pub const THRUST_MAX_KN: f64 = 6000.0;
pub const FUEL_MIN_KG: f64 = 20000.0;
pub const FUEL_MAX_KG: f64 = 200000.0;

// Destination ids
pub const DEST_ISS: u32 = 0;
pub const DEST_MOON: u32 = 1;
pub const DEST_MARS: u32 = 2;
pub const DEST_DEEP: u32 = 3;

// Mission time caps in seconds
pub const CAP_ISS: f64 = 21600.0;
pub const CAP_DEEP: f64 = 691200.0;
