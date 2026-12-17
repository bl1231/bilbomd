"""Fixed regions."""

from openmm import CustomExternalForce
from openmm.unit import nanometer


def apply_fixed_body_constraints(system, positions, bodies, kfixed=100000.0):
    """Restrain the selected atoms to their reference positions (kJ/mol/nm²)."""
    force = CustomExternalForce("0.5 * kfixed * ((x - x0)^2 + (y - y0)^2 + (z - z0)^2)")
    force.addPerParticleParameter("x0")
    force.addPerParticleParameter("y0")
    force.addPerParticleParameter("z0")
    force.addGlobalParameter("kfixed", kfixed)

    for index in sorted({i for body in bodies for i in body}):
        force.addParticle(index, positions[index].value_in_unit(nanometer))

    system.addForce(force)
