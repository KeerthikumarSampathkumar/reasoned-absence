"""Example programs covering every job null is used for, plus unsafe variants.

Each entry: (id, title, null purpose covered, expected verdict, program).
"""
from ra.ir import Program, Fn, Cls, ty

CLASSES = {
    "User": Cls("User", {"name": ty("str"),
                         "address": ty("Address", "NotApplicable"),
                         "email": ty("str", "Withheld")}),
    "Address": Cls("Address", {"city": ty("str")}),
    "Node": Cls("Node", {"val": ty("int"), "next": ty("Node", "End")}),
    "App": Cls("App", {"db": ty("Conn", until="Startup")}),
    "Conn": Cls("Conn", {"url": ty("str")}),
    "Employee": Cls("Employee", {"name": ty("str"),
                                 "manager": ty("Employee", "NotApplicable")}),
    "Resource": Cls("Resource", {"handle": ty("str", "Released")}),
}


# ---- native functions: the "outside world", driven by a scenario env -------
def _user(env, rt, uid):
    rec = env["users"].get(uid)
    if rec is None:
        return rt.absent("NotFound", f"no user with id {uid}")
    name, city, email = rec
    return rt.obj("User", name=name,
                  address=rt.obj("Address", city=city) if city else rt.absent("NotApplicable", "no address on file"),
                  email=email if email != "WITHHELD" else rt.absent("Withheld", "user hid their email"))


def n_find_user(env, rt, uid):
    return _user(env, rt, uid)


def n_fetch_profile(env, rt, uid):
    if not env["network"]:
        return rt.absent("Unavailable", "profile service timed out after 3000 ms")
    return _user(env, rt, uid)


def n_legacy_lookup(env, rt, uid):
    u = _user(env, rt, uid)
    return None if rt.is_absent(u) else u          # old library: plain null


def n_parse_int(env, rt, s):
    try:
        return int(s)
    except ValueError:
        return rt.absent("Failed", f"'{s}' is not a number")


def n_make_list(env, rt):
    node = rt.absent("End")
    for v in range(env["list_len"], 0, -1):
        node = rt.obj("Node", val=v, next=node)
    return node


def n_get_employee(env, rt, eid):
    boss = rt.obj("Employee", name="Meera", manager=rt.absent("NotApplicable", "top of hierarchy"))
    return rt.obj("Employee", name="Arun",
                  manager=boss if env["has_manager"] else rt.absent("NotApplicable", "no manager"))


def n_startup(env, rt, app):
    if env["startup_sets_db"]:
        app.fields["db"] = rt.obj("Conn", url="pg://db.internal:5432")


def n_release(env, rt, r):
    r.fields["handle"] = rt.absent("Released", "handle closed")


def n_input_id(env, rt):
    return env["uid"]


def n_input_text(env, rt):
    return "42" if env["uid"] == 1 else "4x2"


NATIVES = {
    "find_user": Fn("find_user", [("id", ty("int"))], ty("User", "NotFound"), native=n_find_user),
    "fetch_profile": Fn("fetch_profile", [("id", ty("int"))], ty("User", "Unavailable", "NotFound"), native=n_fetch_profile),
    "legacy_lookup": Fn("legacy_lookup", [("id", ty("int"))], ty("User"), legacy=True, native=n_legacy_lookup),
    "parse_int": Fn("parse_int", [("s", ty("str"))], ty("int", "Failed"), native=n_parse_int),
    "make_list": Fn("make_list", [], ty("Node", "End"), native=n_make_list),
    "get_employee": Fn("get_employee", [("id", ty("int"))], ty("Employee"), native=n_get_employee),
    "startup": Fn("startup", [("app", ty("App"))], ty("str"), phase="Startup", native=n_startup),
    "release": Fn("release", [("r", ty("Resource"))], ty("str"), native=n_release),
    "input_id": Fn("input_id", [], ty("int"), native=n_input_id),
    "input_text": Fn("input_text", [], ty("str"), native=n_input_text),
}


def prog(name, fns):
    allf = dict(NATIVES)
    allf.update({f.name: f for f in fns})
    return Program(name, CLASSES, allf)


def main(body, ret=ty("str"), policy=None, phase=None):
    return Fn("main", [], ret, body, policy, phase)


ID = ("call", "id", "input_id", [])
U = ("call", "u", "find_user", ["id"])
RET_NAME = [("get", "n", "u", "name"), ("return", "n")]
GUEST = [("const", "g", "str", "guest"), ("return", "g")]

CORPUS = [
    ("P01", "Lookup used without a check", "Not found", "reject",
     prog("P01", [main([ID, U] + RET_NAME)])),

    ("P02", "Lookup handled with match", "Not found", "accept",
     prog("P02", [main([ID, U, ("match", "u", {"present": RET_NAME, "NotFound": GUEST})])])),

    ("P03", "Linked list walked to its end", "End of structure", "accept",
     prog("P03", [main([("call", "l", "make_list", []), ("const", "s", "int", 0),
                        ("while_present", "l", [("get", "v", "l", "val"), ("add", "s", "s", "v"),
                                                ("get", "l", "l", "next")]),
                        ("return", "s")], ret=ty("int"))])),

    ("P04", "Second list element read without checking", "End of structure", "reject",
     prog("P04", [main([("call", "l", "make_list", []),
                        ("if_present", "l", [("get", "x", "l", "next"), ("get", "y", "x", "val"), ("return", "y")],
                         [("const", "z", "int", 0), ("return", "z")])], ret=ty("int"))])),

    ("P05", "Optional manager, boundary policy supplies a default", "Not applicable", "accept",
     prog("P05", [main([ID, ("call", "e", "get_employee", ["id"]), ("get", "m", "e", "manager"),
                        ("get", "mn", "m", "name"), ("return", "mn")],
                       policy={"NotApplicable": {"action": "default", "value": "(no manager)"}})])),

    ("P06", "Config read before the phase that sets it", "Not yet set", "reject",
     prog("P06", [Fn("early", [("app", ty("App"))], ty("str"),
                     [("get", "c", "app", "db"), ("get", "x", "c", "url"), ("return", "x")], phase="Construct"),
                  main([("new", "app", "App", {}), ("call", "r", "early", ["app"]), ("return", "r")],
                       phase="Construct")])),

    ("P07", "Config read after startup (phase-checked)", "Not yet set", "accept",
     prog("P07", [Fn("handle", [("app", ty("App"))], ty("str"),
                     [("get", "c", "app", "db"), ("get", "x", "c", "url"), ("return", "x")], phase="Running"),
                  main([("new", "app", "App", {}), ("call", None, "startup", ["app"]),
                        ("call", "r", "handle", ["app"]), ("return", "r")], phase="Construct")])),

    ("P08", "Remote profile, absence propagated with its origin", "Unavailable / failure signal", "accept",
     prog("P08", [Fn("show_city", [("id", ty("int"))], ty("str", "Unavailable", "NotFound"),
                     [("call", "u", "fetch_profile", ["id"]), ("get", "a", "u", "address"),
                      ("get", "c", "a", "city"), ("return", "c")],
                     policy={"Unavailable": {"action": "propagate"}, "NotFound": {"action": "propagate"},
                             "NotApplicable": {"action": "default", "value": "(no city)"}}),
                  main([ID, ("call", "r", "show_city", ["id"]), ("return", "r")],
                       ret=ty("str", "Unavailable", "NotFound"))])),

    ("P09", "Hidden email, policy stops with a clear 403", "Withheld", "accept",
     prog("P09", [main([ID, U, ("get", "e", "u", "email"), ("len", "l", "e"), ("return", "l")], ret=ty("int"),
                       policy={"Withheld": {"action": "fail", "message": "403: email is private"},
                               "NotFound": {"action": "fail", "message": "404: user not found"}})])),

    ("P10", "Resource used after it was released", "Released", "reject",
     prog("P10", [main([("const", "h", "str", "fd-7"), ("new", "r", "Resource", {"handle": "h"}),
                        ("call", None, "release", ["r"]), ("get", "x", "r", "handle"),
                        ("len", "k", "x"), ("return", "k")], ret=ty("int"))])),

    ("P11", "Unchecked legacy library result used directly", "Legacy interop", "reject",
     prog("P11", [main([ID, ("call", "u", "legacy_lookup", ["id"])] + RET_NAME)])),

    ("P12", "Legacy result handled through the boundary adapter", "Legacy interop", "accept",
     prog("P12", [main([ID, ("call", "u", "legacy_lookup", ["id"]),
                        ("match", "u", {"present": RET_NAME, "Unknown": GUEST})])])),

    ("P13", "Parse failure handled", "Failure signal", "accept",
     prog("P13", [main([("call", "s", "input_text", []), ("call", "p", "parse_int", ["s"]),
                        ("match", "p", {"present": [("return", "p")],
                                        "Failed": [("const", "z", "int", 0), ("return", "z")]})],
                       ret=ty("int"))])),

    ("P14", "Possibly-absent value passed to a non-null parameter", "Not found", "reject",
     prog("P14", [Fn("greet", [("user", ty("User"))], ty("str"),
                     [("get", "n", "user", "name"), ("return", "n")]),
                  main([ID, U, ("call", "g", "greet", ["u"]), ("return", "g")])])),

    ("P15", "Match forgets one reason (NotFound)", "Exhaustiveness", "reject",
     prog("P15", [main([ID, ("call", "u", "fetch_profile", ["id"]),
                        ("match", "u", {"present": RET_NAME,
                                        "Unavailable": [("const", "m", "str", "service busy, try later"),
                                                        ("return", "m")]})])])),

    ("P16", "Policy propagates a reason the return type does not declare", "Policy misuse", "reject",
     prog("P16", [main([ID, U] + RET_NAME, policy={"NotFound": {"action": "propagate"}})])),

    ("P17", "Check on a copy, use of the original (safe, but rejected)", "Known limitation", "reject",
     prog("P17", [main([ID, U, ("copy", "v", "u"),
                        ("if_present", "v", RET_NAME, GUEST)])])),

    ("P18a", "Profile page with a check at every use", "Annotation burden", "accept",
     prog("P18a", [main([ID, U, ("match", "u", {
         "present": [("get", "a", "u", "address"),
                     ("match", "a", {"present": [("get", "c", "a", "city")],
                                     "NotApplicable": [("const", "c", "str", "(no city)")]}),
                     ("get", "e", "u", "email"),
                     ("match", "e", {"present": [("copy", "e2", "e")],
                                     "Withheld": [("const", "e2", "str", "(hidden)")]}),
                     ("len", "l1", "c"), ("len", "l2", "e2"), ("add", "t", "l1", "l2"), ("return", "t")],
         "NotFound": [("const", "z", "int", -1), ("return", "z")]})], ret=ty("int"))])),

    ("P18b", "Same profile page with one boundary policy", "Annotation burden", "accept",
     prog("P18b", [main([ID, U, ("get", "a", "u", "address"), ("get", "c", "a", "city"),
                         ("get", "e", "u", "email"), ("len", "l1", "c"), ("len", "l2", "e"),
                         ("add", "t", "l1", "l2"), ("return", "t")],
                        ret=ty("int", "NotFound"),
                        policy={"NotFound": {"action": "propagate"},
                                "NotApplicable": {"action": "default", "value": "(no city)"},
                                "Withheld": {"action": "default", "value": "(hidden)"}})])),
]


def scenarios():
    users = {1: ("Asha", "Pune", "asha@example.com"), 2: ("Ravi", None, "WITHHELD")}
    out = []
    for uid in (1, 2, 3):
        for network in (True, False):
            for list_len in (0, 1, 3):
                for has_manager in (True, False):
                    for sets_db in (True, False):
                        out.append({"users": users, "uid": uid, "network": network,
                                    "list_len": list_len, "has_manager": has_manager,
                                    "startup_sets_db": sets_db})
    return out
