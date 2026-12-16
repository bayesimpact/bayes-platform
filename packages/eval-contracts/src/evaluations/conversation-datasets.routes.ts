import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { PROJECT_PATH, projectParamsSchema } from "../common/params.dto"
import { successOutputSchema } from "../review-campaigns/review-campaigns.dto"
import {
  conversationDatasetOutputSchema,
  conversationDatasetParamsSchema,
  conversationDatasetRecordInputSchema,
  conversationDatasetRecordParamsSchema,
  conversationDatasetRecordsInputSchema,
  conversationDatasetRecordsMoveInputSchema,
  conversationDatasetRecordsOutputSchema,
  conversationDatasetRecordsQuerySchema,
  conversationDatasetRecordsStatusInputSchema,
  conversationDatasetSubsetDeleteQuerySchema,
  conversationDatasetSubsetOutputSchema,
  conversationDatasetSubsetParamsSchema,
} from "./conversation-datasets.dto"
import { datasetNameInputSchema } from "./datasets.dto"

const DATASETS_PATH = `${PROJECT_PATH}/evaluation-conversation-datasets`
const DATASET_PATH = `${DATASETS_PATH}/:datasetId`
const SUBSETS_PATH = `${DATASET_PATH}/subsets`

/** The conversation datasets of a project, and their records, for who evaluates its agents. */
export const EvalConversationDatasetsRoutes = {
  getAll: defineSchemaRoute({
    method: "get",
    path: DATASETS_PATH,
    params: projectParamsSchema,
    response: z.array(conversationDatasetOutputSchema),
  }),
  createOne: defineSchemaRoute({
    method: "post",
    path: `${DATASETS_PATH}/createOne`,
    params: projectParamsSchema,
    body: datasetNameInputSchema,
    response: successOutputSchema,
  }),
  renameOne: defineSchemaRoute({
    method: "patch",
    path: `${DATASET_PATH}/rename`,
    params: conversationDatasetParamsSchema,
    body: datasetNameInputSchema,
    response: successOutputSchema,
  }),
  /** Creates a dataset under a new name with a copy of each record of this one: its runs stay. */
  duplicateOne: defineSchemaRoute({
    method: "post",
    path: `${DATASET_PATH}/duplicate`,
    params: conversationDatasetParamsSchema,
    body: datasetNameInputSchema,
    response: conversationDatasetOutputSchema,
  }),
  deleteOne: defineSchemaRoute({
    method: "delete",
    path: DATASET_PATH,
    params: conversationDatasetParamsSchema,
    response: successOutputSchema,
  }),
  getRecords: defineSchemaRoute({
    method: "get",
    path: `${DATASET_PATH}/records`,
    params: conversationDatasetParamsSchema,
    query: conversationDatasetRecordsQuerySchema,
    response: conversationDatasetRecordsOutputSchema,
  }),
  createRecord: defineSchemaRoute({
    method: "post",
    path: `${DATASET_PATH}/records`,
    params: conversationDatasetParamsSchema,
    body: conversationDatasetRecordInputSchema,
    response: successOutputSchema,
  }),
  createRecords: defineSchemaRoute({
    method: "post",
    path: `${DATASET_PATH}/records/bulk`,
    params: conversationDatasetParamsSchema,
    body: conversationDatasetRecordsInputSchema,
    response: successOutputSchema,
  }),
  /**
   * Moves records of the dataset to one of its subsets, or takes them out of their subset: all of
   * them, or none when one is not a record of the dataset.
   */
  moveRecords: defineSchemaRoute({
    method: "post",
    path: `${DATASET_PATH}/records/move`,
    params: conversationDatasetParamsSchema,
    body: conversationDatasetRecordsMoveInputSchema,
    response: successOutputSchema,
  }),
  /** Sets the status of records of the dataset: of all of them, or none when one is not its own or changed since it was read. */
  setRecordsStatus: defineSchemaRoute({
    method: "post",
    path: `${DATASET_PATH}/records/status`,
    params: conversationDatasetParamsSchema,
    body: conversationDatasetRecordsStatusInputSchema,
    response: successOutputSchema,
  }),
  /** Changes a record. Other texts put it back to draft: nobody reviewed them yet. */
  updateRecord: defineSchemaRoute({
    method: "patch",
    path: `${DATASET_PATH}/records/:recordId`,
    params: conversationDatasetRecordParamsSchema,
    body: conversationDatasetRecordInputSchema,
    response: successOutputSchema,
  }),
  deleteRecord: defineSchemaRoute({
    method: "delete",
    path: `${DATASET_PATH}/records/:recordId`,
    params: conversationDatasetRecordParamsSchema,
    response: successOutputSchema,
  }),
  /** Creates an empty subset of the dataset. */
  createSubset: defineSchemaRoute({
    method: "post",
    path: SUBSETS_PATH,
    params: conversationDatasetParamsSchema,
    body: datasetNameInputSchema,
    response: conversationDatasetSubsetOutputSchema,
  }),
  /** Gives a subset of the dataset another name: its records and its runs stay as they are. */
  renameSubset: defineSchemaRoute({
    method: "patch",
    path: `${SUBSETS_PATH}/:subsetId`,
    params: conversationDatasetSubsetParamsSchema,
    body: datasetNameInputSchema,
    response: conversationDatasetSubsetOutputSchema,
  }),
  /**
   * Deletes a subset and the runs that asked it. Its records go with it, stay in the dataset out of
   * any subset, or move to another subset, as `records` says.
   */
  deleteSubset: defineSchemaRoute({
    method: "delete",
    path: `${SUBSETS_PATH}/:subsetId`,
    params: conversationDatasetSubsetParamsSchema,
    query: conversationDatasetSubsetDeleteQuerySchema,
    response: successOutputSchema,
  }),
}
