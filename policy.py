"""Boundary policies: declarative, data-only rules for each absence kind.

A policy is a mapping  kind -> rule  where a rule is one of:

    {"action": "default",   "value": "<string literal>"}
    {"action": "propagate"}
    {"action": "fail",      "message": "<string literal>"}

Policies are deliberately *not* code. They cannot name functions, run
commands, open files or reach the network, so a policy file can never be used
to deliver or trigger malicious behaviour. validate_policy() enforces this.
"""
from __future__ import annotations
from .ir import STANDARD_KINDS

ACTIONS = {
    "default": {"value"},
    "propagate": set(),
    "fail": {"message"},
}
MAX_RULES = 16
MAX_TEXT = 200


class PolicyError(ValueError):
    pass


def validate_policy(policy) -> dict:
    """Return the policy if it is well formed; raise PolicyError otherwise."""
    if policy is None:
        return None
    if not isinstance(policy, dict):
        raise PolicyError("policy must be a mapping of kind -> rule")
    if len(policy) > MAX_RULES:
        raise PolicyError(f"policy has more than {MAX_RULES} rules")
    for kind, rule in policy.items():
        if kind not in STANDARD_KINDS:
            raise PolicyError(f"unknown absence kind {kind!r}")
        if not isinstance(rule, dict) or "action" not in rule:
            raise PolicyError(f"rule for {kind} must be a mapping with an 'action'")
        action = rule["action"]
        if action not in ACTIONS:
            raise PolicyError(f"action {action!r} for {kind} is not allowed; "
                              f"allowed: {sorted(ACTIONS)}")
        extra = set(rule) - {"action"} - ACTIONS[action]
        missing = ACTIONS[action] - set(rule)
        if extra:
            raise PolicyError(f"rule for {kind} has unexpected keys {sorted(extra)}")
        if missing:
            raise PolicyError(f"rule for {kind} is missing {sorted(missing)}")
        for key in ACTIONS[action]:
            val = rule[key]
            if not isinstance(val, str):
                raise PolicyError(f"{kind}.{key} must be a plain string literal")
            if len(val) > MAX_TEXT:
                raise PolicyError(f"{kind}.{key} is longer than {MAX_TEXT} characters")
    return policy
