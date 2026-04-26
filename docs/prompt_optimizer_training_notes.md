# Prompt Optimizer Small Model Notes

## Goal

Train a small model that can rewrite a weak prompt into a stronger prompt for the same user intent.

Stage 1 is not "real prompt search". It is a supervised prompt rewriter:

- input: `intent + weak prompt`
- output: `optimized prompt`

This is deliberate. For a first model that should run smoothly on an RTX 4060, direct prompt-search methods are not the right starting point.

Your current training route is:

1. `SFT` first, to teach the model how a strong optimized prompt should look.
2. Preference optimization later, using your real edited pairs.
3. If you still want `PPO`, use it in stage 2. The data you are collecting now can also support a lighter `DPO/ORPO` comparison baseline.

## What to Borrow

### 1. From APE / OPRO / ProTeGi

Useful idea:

- prompt optimization can be framed as editing a weak instruction into a clearer one
- better prompts tend to become more explicit about objectives, constraints, and output structure

Not ideal for the first local model:

- `APE` and `OPRO` are search-heavy or optimizer-style methods
- `ProTeGi` relies on iterative gradient-like textual criticism and beam search
- these are good inspirations for how to synthesize SFT pairs, not the first thing to deploy as the model itself

### 2. From the small-model OPRO critique

This matters for your hardware target.

The Findings ACL 2024 paper *Revisiting OPRO: The Limitations of Small-Scale LLMs as Optimizers* reports that OPRO has limited effectiveness on smaller models and explicitly recommends using direct instructions with clear objectives and methodologies as a stronger baseline.

For this project, that means:

- do **not** start by asking a tiny model to recursively optimize prompts
- first train it to perform a direct rewrite from weak prompt to strong prompt

### 3. From Preference Optimization Methods

For the later preference stage, your target route is `PPO`, but it is worth keeping `DPO/ORPO` around as cheaper comparison baselines.

Why:

- `PPO` needs a reward signal and a more complex RL loop
- `DPO/ORPO` can use `chosen / rejected` preference pairs more directly
- for a small-model project, lighter baselines are useful because they tell you whether PPO is actually buying quality instead of just complexity

This does not change stage 1: SFT still comes first.

## Recommended Model

### Primary

`Qwen/Qwen2.5-1.5B-Instruct`

Why this is the best first choice here:

- Chinese support is explicitly listed in the model card
- the model card highlights improved instruction following and structured outputs
- parameter count is only `1.54B`, which is realistic for `4-bit QLoRA` on an RTX 4060

### Secondary

`HuggingFaceTB/SmolLM2-1.7B-Instruct`

Use this only if you later want a more English-centric lightweight baseline.

It is compact and the model card explicitly says it is lightweight enough to run on-device, but for your Chinese-first workflow Qwen is the better default.

## Recommended Training Stack

- `transformers`
- `trl`
- `peft`
- `bitsandbytes`
- `accelerate`

Reason:

- TRL `SFTTrainer` directly supports prompt-completion datasets
- PEFT gives us LoRA adapters
- bitsandbytes gives us `QLoRA`-style 4-bit loading

## RTX 4060 Plan

Assumption:

- most likely `8GB VRAM`

Practical first run:

- base model: `Qwen/Qwen2.5-1.5B-Instruct`
- quantization: `4-bit NF4`
- tuning: `LoRA`
- max length: `1024`
- micro-batch: `1`
- grad accumulation: `16`
- epochs: `3`
- learning rate: `2e-4`

If memory is tighter than expected:

- reduce `max_length` to `768`
- keep batch size at `1`
- raise grad accumulation to `24` or `32`

## Why the SFT Data Can Start Synthetic

Your current `promptia` plugin now collects preference data shaped like:

- `prompt_in`
- `rejected`
- `chosen`

That is good for the second stage.

But for the very first stage, we only need the model to learn the **form** of a good rewritten prompt. That is exactly what synthetic SFT pairs are for:

- weak prompt -> strong prompt
- many intents
- consistent style
- no need to wait for enough real user edits

## Dataset Shape

I generated the first SFT dataset as a conversational prompt-completion dataset so it can go directly into `TRL SFTTrainer`.

Each row contains:

- `prompt`: system + user
- `completion`: assistant
- `intent`
- `prompt_in`
- `prompt_out`
- `issue_tags`

The assistant output is **only** the optimized prompt. No explanation.

## Immediate Recommendation

1. Train `Qwen2.5-1.5B-Instruct` or `Qwen2.5-3B-Instruct` with `4-bit QLoRA + SFT` on synthetic plus real prompt pairs first.
2. Inspect generations manually in Promptia.
3. Keep collecting real `prompt_in + rejected + chosen` pairs.
4. Run PPO only after the SFT model is already producing structurally correct optimized prompts.

## Primary Sources

- Qwen2.5-1.5B-Instruct model card: https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct
- Qwen2.5-3B-Instruct model card: https://huggingface.co/Qwen/Qwen2.5-3B-Instruct
- SmolLM2-1.7B-Instruct model card: https://huggingface.co/HuggingFaceTB/SmolLM2-1.7B-Instruct
- TRL SFTTrainer docs: https://huggingface.co/docs/trl/sft_trainer
- TRL PPOTrainer docs: https://huggingface.co/docs/trl/ppo_trainer
- TRL DPOTrainer docs: https://huggingface.co/docs/trl/dpo_trainer
- Transformers bitsandbytes docs: https://huggingface.co/docs/transformers/quantization/bitsandbytes
- QLoRA: https://arxiv.org/abs/2305.14314
- APE: https://arxiv.org/abs/2211.01910
- OPRO: https://arxiv.org/abs/2309.03409
- ProTeGi: https://aclanthology.org/2023.emnlp-main.494/
- Revisiting OPRO (small models): https://arxiv.org/abs/2405.10276
- DPO: https://arxiv.org/abs/2305.18290
