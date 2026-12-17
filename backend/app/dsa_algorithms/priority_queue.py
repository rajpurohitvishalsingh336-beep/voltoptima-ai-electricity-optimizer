"""
DATA STRUCTURES AND ALGORITHMS MODULE: PRIORITY QUEUE (BINARY MAX-HEAP)
Target: Recommendation Prioritization Engine

Algorithm Description:
Custom Binary Max-Heap implementation to rank and serve the highest-impact
energy-saving recommendations. Prioritizes items using a multi-factor score:
Score = (Estimated ₹ Savings * 0.55) + (Feasibility Score * 25.0) + (Comfort Impact * 20.0)

Complexity:
- Push (Insert):     O(log K)
- Pop (Extract Max): O(log K)
- Peek (Inspect Max):O(1)
- Build Heap:        O(K)
- Auxiliary Space:   O(K)
"""

from typing import List, Dict, Any, Optional

class RecommendationPriorityQueue:
    """
    Max-Heap based Priority Queue for sorting recommendations by overall impact score.
    """

    def __init__(self):
        self.heap: List[Dict[str, Any]] = []

    def _parent(self, i: int) -> int:
        return (i - 1) // 2

    def _left_child(self, i: int) -> int:
        return 2 * i + 1

    def _right_child(self, i: int) -> int:
        return 2 * i + 2

    def _swap(self, i: int, j: int):
        self.heap[i], self.heap[j] = self.heap[j], self.heap[i]

    def _calculate_score(self, item: Dict[str, Any]) -> float:
        """
        Multi-criteria priority ranking formula.
        """
        savings_rs = float(item.get("estimated_cost_saved_monthly", 0.0))
        difficulty = item.get("difficulty", "medium").lower()
        
        # Feasibility score (Easy = 1.0, Medium = 0.75, Hard = 0.4)
        feasibility_map = {"easy": 1.0, "medium": 0.75, "moderate": 0.70, "hard": 0.40}
        f_score = feasibility_map.get(difficulty, 0.70)
        
        # User goal preference boost
        goal_boost = 1.25 if item.get("aligns_with_user_goal", False) else 1.0
        
        # Combined composite score
        score = (savings_rs * 0.60 + f_score * 50.0) * goal_boost
        return round(score, 2)

    def push(self, recommendation: Dict[str, Any]):
        """
        Inserts a new recommendation into the priority queue in O(log K) time.
        """
        item = dict(recommendation)
        item["priority_score"] = self._calculate_score(item)
        self.heap.append(item)
        self._sift_up(len(self.heap) - 1)

    def _sift_up(self, index: int):
        curr = index
        while curr > 0:
            p = self._parent(curr)
            if self.heap[curr]["priority_score"] > self.heap[p]["priority_score"]:
                self._swap(curr, p)
                curr = p
            else:
                break

    def pop(self) -> Optional[Dict[str, Any]]:
        """
        Extracts and returns the highest priority recommendation in O(log K) time.
        """
        if not self.heap:
            return None
        if len(self.heap) == 1:
            return self.heap.pop()

        root = self.heap[0]
        self.heap[0] = self.heap.pop()
        self._sift_down(0)
        return root

    def _sift_down(self, index: int):
        curr = index
        size = len(self.heap)

        while True:
            largest = curr
            left = self._left_child(curr)
            right = self._right_child(curr)

            if left < size and self.heap[left]["priority_score"] > self.heap[largest]["priority_score"]:
                largest = left
            if right < size and self.heap[right]["priority_score"] > self.heap[largest]["priority_score"]:
                largest = right

            if largest != curr:
                self._swap(curr, largest)
                curr = largest
            else:
                break

    def peek(self) -> Optional[Dict[str, Any]]:
        """
        Inspects the maximum element in O(1) without removal.
        """
        return self.heap[0] if self.heap else None

    def size(self) -> int:
        return len(self.heap)

    def is_empty(self) -> bool:
        return len(self.heap) == 0

    def get_all_sorted(self) -> List[Dict[str, Any]]:
        """
        Pops all items to produce a complete descending sorted list in O(K log K).
        """
        copy_pq = RecommendationPriorityQueue()
        for item in self.heap:
            copy_pq.push(item)

        sorted_list = []
        while not copy_pq.is_empty():
            sorted_list.append(copy_pq.pop())
        return sorted_list
