import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { prisma } from './_shared/prisma'

type PublishedQuestionRow = {
  id: number
  currentRevision: {
    id: string
    themeCode: string
    difficulty: 'beginner' | 'intermediate' | 'advanced'
    questionText: string
    choices: unknown
    correctAnswerIndex: number
    explanation: string
    wrongChoiceExplanations: unknown
  } | null
}

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    await requireUserId(event)

    const questions: PublishedQuestionRow[] = (await prisma.question.findMany({
      where: {
        status: 'published',
        currentRevisionId: {
          not: null,
        },
        currentRevision: {
          is: {
            theme: {
              isActive: true,
            },
          },
        },
      },
      orderBy: {
        id: 'asc',
      },
      include: {
        currentRevision: true,
      },
    })) as PublishedQuestionRow[]

    return json(
      200,
      questions.flatMap((question: PublishedQuestionRow) => {
        const revision = question.currentRevision

        if (!revision) {
          return []
        }

        return [
          {
            id: question.id,
            revisionId: revision.id,
            theme: revision.themeCode,
            difficulty: revision.difficulty,
            question: revision.questionText,
            choices: revision.choices,
            answerIndex: revision.correctAnswerIndex,
            explanation: revision.explanation,
            wrongChoiceExplanation: revision.wrongChoiceExplanations,
          },
        ]
      }),
    )
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
