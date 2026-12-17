# AI ELECTRICITY CONSUMPTION OPTIMIZER
## B.Tech Computer Science and Engineering — Final Year Major Project Report

---

### **ABSTRACT**
Residential electricity consumers often face erratic billing, opaque tariff calculations, and unexpected monthly bill surges without clear explanations of which appliances contributed to the rise. This project presents the **AI Electricity Consumption Optimizer**, a full-stack, data-driven platform that integrates Document Parsing (OCR), Multi-Slab Tariff Engines, Scikit-Learn Machine Learning (Random Forest Regression), and Grounded AI Assistants to solve household and community energy inefficiencies. Unlike superficial demonstration dashboards, the system enforces mathematical consistency checks on uploaded bills (`current_reading - previous_reading == units_consumed`), runs statistical anomaly detection (IQR & Z-score), accounts for realistic duty cycles (e.g. compressor cycling in refrigeration), and aligns carbon accounting with the Central Electricity Authority (CEA) of India Baseline Database v19 (0.820 kg CO2/kWh).

---

### **CHAPTER 1: INTRODUCTION & PROBLEM STATEMENT**
1. **Opaque Tariff Schedules**: Modern power distribution companies (DISCOMs like MSEDCL, BESCOM, Tata Power) apply volumetric slabs where marginal costs escalate by over 300% across consumption brackets. Consumers are rarely aware when a few extra units push their bill into a punitive tariff slab.
2. **Lack of Appliance-Level Granularity**: Smart meters remain uninstalled across 85% of residential sectors. Consumers require engineering estimates that model duty cycles rather than assuming appliances operate continuously at peak wattage.
3. **The AI Hallucination Problem**: Generic LLMs invent electricity readings and fabricate arbitrary savings numbers. This platform enforces strict database grounding: calculations are performed in deterministic Python modules, and LLMs are constrained strictly to explain verified records.

---

### **CHAPTER 2: MATHEMATICAL FORMULATIONS**

#### 2.1 Appliance Energy Calculation
The estimated monthly electricity consumption for an appliance is given by:
$$E_{\text{monthly}} = \frac{P_{\text{rated}} \times H_{\text{daily}} \times Q \times D_{\text{month}} \times \delta}{1000} \quad (\text{kWh})$$

Where:
- $P_{\text{rated}}$ = Nameplate wattage (Watts)
- $H_{\text{daily}}$ = Daily operating hours (Hours)
- $Q$ = Quantity of identical appliances
- $D_{\text{month}}$ = Active days per month (typically 30)
- $\delta$ = Operational duty factor ($\delta = 0.40$ for refrigerator compressors, $\delta = 0.70$ for inverter ACs, $\delta = 1.00$ for resistive heating).

#### 2.2 Volumetric Tariff Slab Formulation
Given consumption $U$ kWh and slabs $S_k = [a_k, b_k]$ with per-unit rates $r_k$:
$$\text{Energy Charges} = \sum_{k=1}^{M} \min\left(\max(0, U - a_k), b_k - a_k\right) \times r_k$$
$$\text{Total Bill} = \text{Energy Charges} + (L_{\text{sanctioned}} \times C_{\text{fixed}}) + (U \times C_{\text{FAC}}) + \text{Tax}_{\text{Duty}} - \text{Subsidies}$$

#### 2.3 Statistical Anomaly Detection (IQR)
For historical billing sequence $U_1, U_2, \dots, U_n$:
$$\text{IQR} = Q_3 - Q_1$$
$$\text{Threshold}_{\text{Upper}} = Q_3 + 1.5 \times \text{IQR}$$
An alert is flagged whenever $U_{\text{current}} > \text{Threshold}_{\text{Upper}}$ and $U_{\text{current}} - \text{Median} > 25\text{ kWh}$.

---

### **CHAPTER 3: MACHINE LEARNING FORECASTING**
The forecasting module uses historical billing records to predict next month's consumption:
1. **Feature Vectors**: $X_t = [U_{t-1}, U_{t-2}, \text{MA}_2(U), \text{Month}]$.
2. **Model**: `RandomForestRegressor(n_estimators=50, max_depth=3)`.
3. **Evaluation Metrics**:
   - Mean Absolute Error: $\text{MAE} = \frac{1}{n}\sum_{i=1}^{n} |y_i - \hat{y}_i|$
   - Root Mean Squared Error: $\text{RMSE} = \sqrt{\frac{1}{n}\sum_{i=1}^{n} (y_i - \hat{y}_i)^2}$
4. **Fallback Handling**: If $n < 3$, the system switches to a transparent weighted baseline rather than overfitting.

---

### **CHAPTER 4: EXPERIMENTAL RESULTS & VALIDATION**
- **PyTest Unit Tests**: All 5 test suites (`test_msedcl_tariff_slabs`, `test_bill_validation_math_consistency`, `test_environmental_carbon_metrics`, `test_anomaly_detection`, `test_ml_forecaster`) passed in 3.55s with zero errors.
- **Frontend Build**: 17 static Next.js 15 pages generated with zero TypeScript compilation warnings.
