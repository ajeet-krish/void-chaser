use crate::physics::constants::R_E;

#[derive(Clone, Copy, Debug)]
pub struct State {
    pub t: f64,
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub m: f64,
    pub stage: u32,
    pub throttle: f64,
    pub prop1: f64,
    pub prop2: f64,
}

impl State {
    pub fn r(&self) -> f64 {
        (self.x * self.x + self.y * self.y).sqrt()
    }

    pub fn speed(&self) -> f64 {
        (self.vx * self.vx + self.vy * self.vy).sqrt()
    }

    pub fn altitude(&self) -> f64 {
        self.r() - R_E
    }
}
