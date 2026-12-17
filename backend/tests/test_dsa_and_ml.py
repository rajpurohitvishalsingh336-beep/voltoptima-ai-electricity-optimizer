import pytest
import numpy as np
from app.dsa_algorithms.sorting import ApplianceSorter
from app.dsa_algorithms.greedy_optimizer import GreedyEnergyOptimizer
from app.dsa_algorithms.dynamic_programming import DynamicProgrammingScheduler
from app.dsa_algorithms.priority_queue import RecommendationPriorityQueue
from app.dsa_algorithms.hash_map import ApplianceHashMap
from app.dsa_algorithms.graph_scheduler import ApplianceDependencyGraph
from app.ml_models.ml_pipeline import ElectricityMLEngine
from app.dataset_processing.csv_processor import DatasetProcessor
from app.optimization_engine.plan_generator import OptimizationPlanGenerator

SAMPLE_APPLIANCES = [
    {"name": "1.5 Ton AC", "category": "air_conditioner", "rated_wattage": 1450, "daily_usage_hours": 6.0, "days_used_per_month": 30, "duty_cycle": 0.6, "quantity": 1, "estimated_monthly_kwh": 156.6},
    {"name": "Double Door Refrigerator", "category": "refrigerator", "rated_wattage": 210, "daily_usage_hours": 24.0, "days_used_per_month": 30, "duty_cycle": 0.4, "quantity": 1, "estimated_monthly_kwh": 60.48},
    {"name": "BLDC Ceiling Fan", "category": "ceiling_fan", "rated_wattage": 28, "daily_usage_hours": 14.0, "days_used_per_month": 30, "duty_cycle": 1.0, "quantity": 3, "estimated_monthly_kwh": 35.28},
    {"name": "Storage Geyser", "category": "water_heater", "rated_wattage": 2000, "daily_usage_hours": 1.0, "days_used_per_month": 30, "duty_cycle": 1.0, "quantity": 1, "estimated_monthly_kwh": 60.0}
]

SAMPLE_BILLS = [
    {"bill_month": 8, "bill_year": 2026, "units_consumed": 190, "total_amount": 1058.90},
    {"bill_month": 9, "bill_year": 2026, "units_consumed": 215, "total_amount": 1226.65},
    {"bill_month": 10, "bill_year": 2026, "units_consumed": 240, "total_amount": 1453.15},
    {"bill_month": 11, "bill_year": 2026, "units_consumed": 300, "total_amount": 2006.75}
]

# 1. DSA Sorting Tests
def test_dsa_merge_and_heap_sort():
    merge_sorted = ApplianceSorter.merge_sort(SAMPLE_APPLIANCES, key="estimated_monthly_kwh", descending=True)
    heap_sorted = ApplianceSorter.heap_sort(SAMPLE_APPLIANCES, key="estimated_monthly_kwh", descending=True)
    
    assert merge_sorted[0]["name"] == "1.5 Ton AC"
    assert merge_sorted[-1]["name"] == "BLDC Ceiling Fan"
    assert len(merge_sorted) == len(SAMPLE_APPLIANCES)
    
    assert heap_sorted[0]["name"] == "1.5 Ton AC"
    assert heap_sorted[-1]["name"] == "BLDC Ceiling Fan"

# 2. DSA Greedy Optimizer Tests
def test_dsa_greedy_optimizer():
    res = GreedyEnergyOptimizer.optimize_usage(
        appliances=SAMPLE_APPLIANCES,
        target_reduction_kwh=40.0,
        protected_appliance_names=["Double Door Refrigerator"]
    )
    assert res["total_kwh_saved"] > 0
    # Refrigerator hours must remain untouched
    fridge_sched = next(s for s in res["schedules"] if s["category"] == "refrigerator")
    assert fridge_sched["daily_hours_reduced"] == 0.0

# 3. DSA Dynamic Programming Tests
def test_dsa_dp_knapsack():
    res = DynamicProgrammingScheduler.optimize_energy_allocation(
        appliances=SAMPLE_APPLIANCES,
        max_daily_budget_kwh=8.0
    )
    assert res["total_allocated_daily_kwh"] <= 8.5
    assert len(res["allocations"]) == len(SAMPLE_APPLIANCES)

# 4. DSA Priority Queue Tests
def test_dsa_priority_queue():
    pq = RecommendationPriorityQueue()
    pq.push({"name": "Low Save", "estimated_cost_saved_monthly": 50, "difficulty": "hard"})
    pq.push({"name": "High Save", "estimated_cost_saved_monthly": 600, "difficulty": "easy"})
    
    top = pq.pop()
    assert top["name"] == "High Save"
    assert pq.size() == 1

# 5. DSA Hash Map Tests
def test_dsa_hash_map():
    hmap = ApplianceHashMap(capacity=4)
    hmap.put("ac", {"power": 1450})
    hmap.put("fridge", {"power": 210})
    hmap.put("fan", {"power": 28})
    hmap.put("geyser", {"power": 2000}) # triggers resize
    
    assert hmap.get("ac")["power"] == 1450
    assert hmap.contains("fridge") is True
    assert hmap.delete("fan") is True
    assert hmap.contains("fan") is False

# 6. DSA Graph Scheduling Tests
def test_dsa_graph_dag():
    graph = ApplianceDependencyGraph()
    graph.add_appliance("Water Pump", 750)
    graph.add_appliance("Water Heater", 2000)
    graph.add_dependency("Water Pump", "Water Heater")
    
    assert graph.detect_cycle_dfs() is False
    topo = graph.topological_sort_kahns()
    assert topo["status"] == "success"
    # Water Pump must appear before Water Heater
    p_idx = topo["scheduling_order"].index("Water Pump")
    h_idx = topo["scheduling_order"].index("Water Heater")
    assert p_idx < h_idx

# 7. ML Pipeline Tests
def test_ml_linear_regression():
    res = ElectricityMLEngine.run_linear_regression(SAMPLE_BILLS)
    assert res["status"] == "trained"
    assert res["slope"] > 0 # Consumption is increasing from 190 to 300
    assert res["predicted_next_month_units"] > 250

def test_ml_random_forest():
    res = ElectricityMLEngine.train_and_forecast_random_forest(SAMPLE_BILLS, SAMPLE_APPLIANCES)
    assert res["status"] == "trained"
    assert res["predicted_units"] > 0
    assert res["lower_bound_units"] <= res["predicted_units"] <= res["upper_bound_units"]
    assert "evaluation_metrics" in res

def test_ml_isolation_forest():
    # Insert an obvious 800 unit spike
    bills_with_spike = list(SAMPLE_BILLS) + [{"bill_month": 12, "bill_year": 2026, "units_consumed": 850, "total_amount": 7500}]
    res = ElectricityMLEngine.detect_consumption_anomalies(bills_with_spike)
    assert res["status"] == "completed"
    assert any(a["units_consumed"] == 850 for a in res["anomalies"])

def test_ml_kmeans_clustering():
    res = ElectricityMLEngine.cluster_consumption_profiles(300.0)
    assert "assigned_cluster" in res
    assert len(res["cluster_centroids"]) == 3

# 8. CSV Dataset Processing Tests
def test_csv_processor():
    csv_bytes = b"bill_year,bill_month,units_consumed,total_amount\n2026,1,210,1200\n2026,2,230,1350\n2026,2,230,1350"
    res = DatasetProcessor.process_consumption_csv(csv_bytes, "test.csv")
    assert res["valid"] is True
    assert res["duplicates_removed"] == 1
    assert len(res["records"]) == 2

# 9. Optimization Plan Generator Tests
def test_optimization_plan_generator():
    res = OptimizationPlanGenerator.generate_all_plans(
        appliances=SAMPLE_APPLIANCES,
        actual_meter_units=300.0,
        sanctioned_load_kw=2.0,
        provider_name="APSPDCL"
    )
    assert res["status"] == "success"
    assert "easy" in res["plans"]
    assert "balanced" in res["plans"]
    assert "maximum" in res["plans"]
    assert res["plans"]["easy"]["monthly_money_saved_rs"] > 0
    assert res["plans"]["maximum"]["monthly_money_saved_rs"] >= res["plans"]["easy"]["monthly_money_saved_rs"]
