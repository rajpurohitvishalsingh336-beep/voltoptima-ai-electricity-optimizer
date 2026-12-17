"""
DATA STRUCTURES AND ALGORITHMS MODULE: GRAPH ALGORITHMS (DAG & TOPOLOGICAL SORT)
Target: Appliance Scheduling Dependencies & Peak Load Feasibility Graph

Algorithm Description:
Represents the household as a Directed Acyclic Graph (DAG) where nodes are electrical appliances
and directed edges (u -> v) represent sequential operating prerequisites.
Example dependencies:
- Water Pump -> Water Heater (tank must be filled before geyser operation).
- Washing Machine -> Electric Iron (clothes must be washed before ironing).
- EV Charger / Storage Battery -> Discharge Cycle.

Algorithms Implemented:
1. Kahn's Algorithm (BFS-based Topological Sort): Generates valid sequence of operation.
2. DFS Cycle Detection: Guarantees dependency graph acyclicity.
3. Peak Load Feasibility (Conflict Graph): Identifies simultaneous appliance groups that violate
   the household's sanctioned load threshold (kW).

Complexity:
- Topological Sort:  O(V + E) time, O(V + E) space.
- Cycle Detection:   O(V + E) time, O(V) recursion stack.
- Conflict Coloring: O(V^2) pairwise compatibility validation.
"""

from typing import Dict, List, Set, Any, Optional
from collections import deque

class ApplianceDependencyGraph:
    """
    DAG representation of household electrical tasks and power constraints.
    """

    def __init__(self):
        self.adj_list: Dict[str, List[str]] = {}
        self.in_degree: Dict[str, int] = {}
        self.nodes: Dict[str, Dict[str, Any]] = {}

    def add_appliance(self, name: str, wattage: float, category: str = "general"):
        key = name.lower().strip()
        if key not in self.nodes:
            self.nodes[key] = {
                "name": name,
                "wattage": wattage,
                "category": category
            }
            self.adj_list[key] = []
            self.in_degree[key] = 0

    def add_dependency(self, prerequisite: str, dependent: str):
        """
        Adds directed edge: prerequisite -> dependent
        """
        u = prerequisite.lower().strip()
        v = dependent.lower().strip()

        if u in self.nodes and v in self.nodes:
            if v not in self.adj_list[u]:
                self.adj_list[u].append(v)
                self.in_degree[v] = self.in_degree.get(v, 0) + 1

    def detect_cycle_dfs(self) -> bool:
        """
        DFS cycle detection: returns True if cycle exists (invalid dependency).
        Time Complexity: O(V + E)
        """
        visited: Set[str] = set()
        rec_stack: Set[str] = set()

        def _dfs(node: str) -> bool:
            visited.add(node)
            rec_stack.add(node)

            for neighbor in self.adj_list.get(node, []):
                if neighbor not in visited:
                    if _dfs(neighbor):
                        return True
                elif neighbor in rec_stack:
                    return True

            rec_stack.remove(node)
            return False

        for node in self.nodes:
            if node not in visited:
                if _dfs(node):
                    return True
        return False

    def topological_sort_kahns(self) -> Dict[str, Any]:
        """
        Kahn's Algorithm for Topological Ordering.
        Time Complexity:  O(V + E)
        Space Complexity: O(V)

        Returns valid linear sequence of appliance scheduling.
        """
        if self.detect_cycle_dfs():
            return {
                "status": "error",
                "message": "Circular dependency detected in appliance scheduling constraints."
            }

        in_deg = dict(self.in_degree)
        queue = deque([node for node, deg in in_deg.items() if deg == 0])
        order = []

        while queue:
            curr = queue.popleft()
            order.append(self.nodes[curr]["name"])

            for neighbor in self.adj_list.get(curr, []):
                in_deg[neighbor] -= 1
                if in_deg[neighbor] == 0:
                    queue.append(neighbor)

        if len(order) != len(self.nodes):
            return {"status": "error", "message": "Graph possesses an unresolved dependency cycle."}

        return {
            "status": "success",
            "algorithm": "Kahn's Algorithm (Topological Sort)",
            "time_complexity": "O(V + E)",
            "space_complexity": "O(V)",
            "scheduling_order": order,
            "total_appliances": len(order)
        }

    def check_peak_load_conflicts(self, sanctioned_load_kw: float) -> List[Dict[str, Any]]:
        """
        Conflict detection: Identifies high-draw appliances that cannot be scheduled
        simultaneously without tripping the main circuit breaker / exceeding sanctioned load.
        """
        max_watts = sanctioned_load_kw * 1000.0
        conflicts = []
        app_list = list(self.nodes.values())

        for i in range(len(app_list)):
            for j in range(i + 1, len(app_list)):
                a1 = app_list[i]
                a2 = app_list[j]
                combined_watts = a1["wattage"] + a2["wattage"]
                if combined_watts > max_watts:
                    conflicts.append({
                        "appliance_1": a1["name"],
                        "appliance_2": a2["name"],
                        "combined_watts": combined_watts,
                        "sanctioned_watts_limit": max_watts,
                        "excess_watts": combined_watts - max_watts,
                        "recommendation": f"Schedule '{a1['name']}' ({a1['wattage']}W) and '{a2['name']}' ({a2['wattage']}W) at separate non-overlapping hours."
                    })

        return conflicts
