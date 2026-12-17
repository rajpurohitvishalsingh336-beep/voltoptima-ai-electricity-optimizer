"""
DATA STRUCTURES AND ALGORITHMS MODULE: HASH MAP (SEPARATE CHAINING)
Target: High-Performance Appliance & Tariff Lookup Table

Algorithm Description:
Custom Hash Map implementation using Separate Chaining (Linked Nodes) for collision resolution.
Features a polynomial rolling hash function with prime modulus and dynamic auto-resizing
when the load factor exceeds 0.75.

Complexity:
- Average Lookup (Get):    O(1)
- Average Insertion (Put): O(1)
- Average Deletion:        O(1)
- Worst Case (All Collide):O(N) (mitigated by dynamic resizing)
- Space Complexity:        O(Capacity + N)
"""

from typing import Any, Optional, List, Tuple

class HashNode:
    def __init__(self, key: str, value: Any):
        self.key: str = key
        self.value: Any = value
        self.next: Optional['HashNode'] = None

class ApplianceHashMap:
    """
    Custom separate-chaining hash table for O(1) appliance usage and profile indexing.
    """

    INITIAL_CAPACITY = 16
    LOAD_FACTOR_THRESHOLD = 0.75
    POLYNOMIAL_BASE = 31

    def __init__(self, capacity: int = INITIAL_CAPACITY):
        self.capacity: int = capacity
        self.size: int = 0
        self.buckets: List[Optional[HashNode]] = [None] * self.capacity

    def _hash(self, key: str) -> int:
        """
        Polynomial rolling hash function:
        hash = (s[0]*p^(n-1) + s[1]*p^(n-2) + ... + s[n-1]) % capacity
        """
        hash_val = 0
        for char in key:
            hash_val = (hash_val * self.POLYNOMIAL_BASE + ord(char)) % self.capacity
        return hash_val

    def _resize(self, new_capacity: int):
        """
        Rehashes all existing entries into an expanded bucket array in O(N).
        """
        old_buckets = self.buckets
        self.capacity = new_capacity
        self.buckets = [None] * self.capacity
        self.size = 0

        for head in old_buckets:
            curr = head
            while curr is not None:
                self.put(curr.key, curr.value)
                curr = curr.next

    def put(self, key: str, value: Any):
        """
        Inserts or updates a key-value mapping in O(1) amortized time.
        """
        if (self.size + 1) / self.capacity > self.LOAD_FACTOR_THRESHOLD:
            self._resize(self.capacity * 2)

        idx = self._hash(key)
        curr = self.buckets[idx]

        while curr is not None:
            if curr.key == key:
                curr.value = value
                return
            curr = curr.next

        # Key not found; prepend new node to the bucket chain
        new_node = HashNode(key, value)
        new_node.next = self.buckets[idx]
        self.buckets[idx] = new_node
        self.size += 1

    def get(self, key: str, default: Any = None) -> Any:
        """
        Retrieves the value associated with key in O(1) average time.
        """
        idx = self._hash(key)
        curr = self.buckets[idx]

        while curr is not None:
            if curr.key == key:
                return curr.value
            curr = curr.next

        return default

    def contains(self, key: str) -> bool:
        return self.get(key) is not None

    def delete(self, key: str) -> bool:
        """
        Removes the key-value pair in O(1) average time.
        """
        idx = self._hash(key)
        curr = self.buckets[idx]
        prev = None

        while curr is not None:
            if curr.key == key:
                if prev is None:
                    self.buckets[idx] = curr.next
                else:
                    prev.next = curr.next
                self.size -= 1
                return True
            prev = curr
            curr = curr.next

        return False

    def keys(self) -> List[str]:
        result = []
        for head in self.buckets:
            curr = head
            while curr:
                result.append(curr.key)
                curr = curr.next
        return result

    def values(self) -> List[Any]:
        result = []
        for head in self.buckets:
            curr = head
            while curr:
                result.append(curr.value)
                curr = curr.next
        return result

    def items(self) -> List[Tuple[str, Any]]:
        result = []
        for head in self.buckets:
            curr = head
            while curr:
                result.append((curr.key, curr.value))
                curr = curr.next
        return result

    def load_factor(self) -> float:
        return self.size / self.capacity
