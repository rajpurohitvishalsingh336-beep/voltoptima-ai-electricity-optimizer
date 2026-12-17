"""
DATA STRUCTURES AND ALGORITHMS MODULE: SORTING ALGORITHMS
Target: Appliance Ranking by Estimated Monthly Consumption (kWh)

Algorithms Implemented:
1. Merge Sort: Divide and Conquer, Stable, O(N log N) Time, O(N) Space
2. Heap Sort: Binary Max/Min Heap based, In-place, O(N log N) Time, O(1) Auxiliary Space
"""

from typing import List, Dict, Any, Callable

class ApplianceSorter:
    """
    Dedicated sorting engine for ranking electrical appliances.
    Supports both Merge Sort and Heap Sort with customizable key extractors.
    """

    @staticmethod
    def merge_sort(
        appliances: List[Dict[str, Any]], 
        key: str = "estimated_monthly_kwh", 
        descending: bool = True
    ) -> List[Dict[str, Any]]:
        """
        Merge Sort Algorithm
        --------------------
        Time Complexity:
            - Best Case:    O(N log N)
            - Average Case: O(N log N)
            - Worst Case:   O(N log N)
        Space Complexity:   O(N) auxiliary space

        Stability: Stable (preserves original relative order of appliances with equal consumption).
        """
        arr = list(appliances)
        if len(arr) <= 1:
            return arr

        def _merge(left: List[Dict[str, Any]], right: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
            merged = []
            i = j = 0
            while i < len(left) and j < len(right):
                val_left = float(left[i].get(key, 0.0))
                val_right = float(right[j].get(key, 0.0))
                
                # Check ordering
                if descending:
                    condition = val_left >= val_right
                else:
                    condition = val_left <= val_right

                if condition:
                    merged.append(left[i])
                    i += 1
                else:
                    merged.append(right[j])
                    j += 1

            merged.extend(left[i:])
            merged.extend(right[j:])
            return merged

        def _sort(items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
            if len(items) <= 1:
                return items
            mid = len(items) // 2
            left = _sort(items[:mid])
            right = _sort(items[mid:])
            return _merge(left, right)

        return _sort(arr)

    @staticmethod
    def heap_sort(
        appliances: List[Dict[str, Any]], 
        key: str = "estimated_monthly_kwh", 
        descending: bool = True
    ) -> List[Dict[str, Any]]:
        """
        Heap Sort Algorithm
        -------------------
        Time Complexity:
            - Best Case:    O(N log N)
            - Average Case: O(N log N)
            - Worst Case:   O(N log N)
        Space Complexity:   O(1) auxiliary space (in-place)
        
        Uses a Binary Heap to systematically extract maximum/minimum elements.
        """
        arr = list(appliances)
        n = len(arr)
        if n <= 1:
            return arr

        def _heapify(array: List[Dict[str, Any]], size: int, root: int):
            target = root
            left = 2 * root + 1
            right = 2 * root + 2

            val_target = float(array[target].get(key, 0.0))

            # If descending sort is requested, build a min-heap to extract ascending and reverse,
            # or build max-heap and swap
            if left < size:
                val_left = float(array[left].get(key, 0.0))
                if (val_left < val_target if descending else val_left > val_target):
                    target = left
                    val_target = val_left

            if right < size:
                val_right = float(array[right].get(key, 0.0))
                if (val_right < val_target if descending else val_right > val_target):
                    target = right

            if target != root:
                array[root], array[target] = array[target], array[root]
                _heapify(array, size, target)

        # Build initial heap (rearrange array)
        for i in range(n // 2 - 1, -1, -1):
            _heapify(arr, n, i)

        # One by one extract elements from heap
        for i in range(n - 1, 0, -1):
            arr[i], arr[0] = arr[0], arr[i] # Move current root to end
            _heapify(arr, i, 0)

        return arr
