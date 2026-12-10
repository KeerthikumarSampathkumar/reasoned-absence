"""Security model.

1. Certificates are *untrusted hints*. A compiler attaches a certificate to
   compiled code, but the loader always re-runs the verifier. A forged or
   stale certificate can therefore never make unsafe code load.

2. Releases of the verifier itself are protected by threshold signatures
   (k-of-n maintainers, Ed25519), a pinned maintainer key set, and a
   monotonically increasing version number to block rollback attacks.
"""
from __future__ import annotations
import hashlib
import json
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey, Ed25519PublicKey)
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from .ir import Program, program_hash
from .verifier import verify


# ---- 1. certificates (producer is untrusted) -------------------------------
def make_certificate(program: Program) -> dict:
    errs = verify(program)
    return {"program_hash": program_hash(program), "accepted": not errs,
            "summaries": {n: sorted(f.ret.kinds) for n, f in program.fns.items()}}


def load(program: Program, certificate: dict) -> tuple:
    """Loader decision. Returns (accepted, reasons)."""
    reasons = []
    if certificate.get("program_hash") != program_hash(program):
        reasons.append("certificate does not match this code (hash mismatch)")
    errs = verify(program)              # never trust the certificate's verdict
    if errs:
        reasons.append(f"verifier rejected the code ({len(errs)} errors), "
                       f"whatever the certificate claims")
    return (not reasons, reasons)


# ---- 2. signed releases of the verifier -----------------------------------
def raw(pub: Ed25519PublicKey) -> bytes:
    return pub.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)


def sign_release(payload: bytes, version: int, key: Ed25519PrivateKey) -> dict:
    msg = hashlib.sha256(payload).digest() + version.to_bytes(8, "big")
    return {"key": raw(key.public_key()).hex(), "sig": key.sign(msg).hex()}


def accept_release(payload: bytes, version: int, signatures: list,
                   trusted_keys: list, threshold: int, installed_version: int):
    """Install a verifier release only if k distinct trusted maintainers signed
    exactly this payload and version, and the version moves forward."""
    if version <= installed_version:
        return False, f"rollback blocked: version {version} <= installed {installed_version}"
    msg = hashlib.sha256(payload).digest() + version.to_bytes(8, "big")
    trusted = {raw(k).hex(): k for k in trusted_keys}
    good = set()
    for s in signatures:
        k = trusted.get(s["key"])
        if k is None:
            continue                     # signature from an unknown key: ignored
        try:
            k.verify(bytes.fromhex(s["sig"]), msg)
            good.add(s["key"])
        except InvalidSignature:
            pass
    if len(good) < threshold:
        return False, f"only {len(good)} valid trusted signature(s); {threshold} required"
    return True, f"{len(good)} of {len(trusted)} maintainers signed"
